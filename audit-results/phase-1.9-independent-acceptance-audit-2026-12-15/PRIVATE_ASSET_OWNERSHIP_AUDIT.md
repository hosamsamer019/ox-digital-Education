# Phase 1.9 — Workstream B: Private Assessment Assets & Ownership Audit (`SEC-05`)

**Classification:** **`PARTIALLY VERIFIED`** *(Static path & symlink controls: **`INDEPENDENTLY VERIFIED`**; `TemporaryAsset` durable ownership & private cloud bucket separation: deferred to Phase 2 / Ops)*

---

## 1. Execution Chain & All 11 Adversarial Path Cases (`INDEPENDENTLY VERIFIED`)
- **Route & Static Order:** `services/course-service/src/index.ts:45-46` calls `mountSecureUploads` (`staticUploads.middleware.ts:107-123`), mounting `app.get('/uploads/assessment-assets/:filename', verifyToken, serveAuthorizedAssessmentAsset)` **before** `app.use('/uploads', createSafeUploadsGuard(root), express.static(root, { dotfiles: 'deny', index: false, redirect: false }))`.
- **All 11 Path Cases Verified in Code:**
  1. `/uploads/assessment-assets/<uuid>.<ext>` -> Authenticated `serveAuthorizedAssessmentAsset` (401 unauth, uniform 404 cross-tenant).
  2. `/uploads/./assessment-assets/<uuid>.<ext>` -> Rejected `400` (`parseSafeUploadSegments:53`).
  3. `%2e` encoded dot -> Decoded to `.`, rejected `400`.
  4. `%252e` double-encoded dot -> Residual `/%[0-9a-f]{2}/i` rejected `400` (`L47`).
  5. `%2f`, `%5c`, `\` -> Backslash rejected `400`; `%2f` hits `isPathWithin(resolved, privateDir)` -> uniform `404` (`L78`).
  6. Mixed case -> Express routes to auth controller; nested variants caught by `normalizeForCompare` -> `404`.
  7. Repeated `//` -> Collapsed by `.split('/').filter(Boolean)` -> `404`.
  8. `..` traversal -> Rejected `400` + `isPathWithin(resolved, root)` (`L74`).
  9. Symlinks/junctions -> `fs.realpathSync` enforced in BOTH `createSafeUploadsGuard` (`L88-98`) and `serveAuthorizedAssessmentAsset` (`privateAsset.controller.ts:111-120`).
  10. Query strings -> Stripped by `req.path`; `?token=` rejected because `classifyStreamingPath` only matches `/lessons/:id/(stream|hls)`.
  11. Malformed UUIDs/extensions -> `privateAsset.controller.ts:11,22` strict UUID regex -> `400`; non-GET/HEAD -> `404`.

## 2. Cloud Storage Privacy Findings
- **Verified in Code:** `storage.adapter.ts:254,267-268,288-289` returns `/uploads/assessment-assets/${safeBasename}` (never public R2/Supabase URLs) for `keyPrefix === 'assessment-assets'`; `privateAsset.controller.ts:95-102` proxies bytes server-side via `fetchPrivateCloudAssetBuffer` after authorization with zero redirects or public fallbacks.
- **Remaining Architectural/Ops Limitation (HIGH):** `storage.adapter.ts:256-298` writes `assessment-assets/*` into the **same** `R2_BUCKET`/`SUPABASE_BUCKET` used for public uploads. If that bucket has public read access enabled (required for `R2_PUBLIC`/`getPublicUrl`), the raw object URL remains directly downloadable if an attacker knows the bucket domain and UUID. A dedicated private bucket + migration of legacy objects is required before production cloud storage use.
- **Startup Order Finding (HIGH):** `storage.adapter.ts:33-85` reads `process.env` at ESM module import time (before `dotenv.config()` in `course-service/src/index.ts:22`), silently falling back to `local` disk if credentials come only from `.env`.

## 3. `TemporaryAsset` Ownership: Code-Enforced vs Phase 2 Schema-Required
- **Code-Enforced Today:**
  - `serveAuthorizedAssessmentAsset` (`privateAsset.controller.ts:58-86`): Fails closed (`404`) when `assessmentId === null` or cross-institution.
  - `deleteQuestionAsset` (`assessment.controller.ts:1504-1523`): Fails closed (`403`) on unlinked drafts (`!asset.assessmentId`) and enforces institution + PM/teacher ownership on linked assets.
  - `linkQuestionAssetsToAssessment` (`L1363-1376`): Requires `assessmentId: null`, blocking hijacking of already-linked assets.
  - `cleanupAssessmentAssets` (`L1604-1633`): Requires `assessmentId` belonging to caller's institution.
- **Remaining Gaps:**
  - **HIGH (Phase 2 Schema Required):** `TemporaryAsset` (`schema.prisma:841-858`) lacks `institutionId` and `uploaderId`. If an attacker in Institution B obtains an unlinked draft UUID before Institution A saves its assessment, `linkQuestionAssetsToAssessment` can bind that unlinked draft to Institution B's assessment.
  - **MEDIUM (Code Polish):** `uploadQuestionAsset` (`assessment.controller.ts:1406`) checks `if (assessment.course && assessment.course.institutionId !== callerInstId)` (should fail closed on `!assessmentInstId`, though `Assessment.courseId` is non-nullable in Prisma schema).
  - **LOW:** `validateImageSignature` allows `.gif`, but `privateAsset.controller.ts:11` only allows `jpg|jpeg|png|webp`.
