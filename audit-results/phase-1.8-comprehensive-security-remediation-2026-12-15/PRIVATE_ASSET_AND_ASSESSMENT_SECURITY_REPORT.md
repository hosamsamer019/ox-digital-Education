# Phase 1.8 — Private Asset & `/api/assessments` Security Report (`SEC-05` & `SEC-02`)

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Classifications:** `SEC-02` = **`INDEPENDENTLY VERIFIED`** | `SEC-05` = **`PARTIALLY VERIFIED`** *(strictly due to Phase 2 `TemporaryAsset` schema ownership columns & pre-existing public cloud bucket policy)*

---

## 1. Private Assessment Asset Security (`SEC-05`)

### A. Static Path-Normalization Bypass Eliminated
- **New Module:** `services/course-service/src/middlewares/staticUploads.middleware.ts`, wired in `services/course-service/src/index.ts:45-46`.
- **Controls:**
  - `parseSafeUploadSegments`: Decodes once, rejects residual `%[0-9a-f]{2}` (double-encoding like `%252e`), `\0`, `\\`, `.`, `..`, dotfiles, `:`, and Windows trailing dot/space aliases (`assessment-assets.`).
  - `createSafeUploadsGuard`: Decides on the **resolved** path (`isPathWithin(resolved, privateDir)` -> uniform `404`) and verifies `fs.realpathSync` symlink/junction boundaries inside `uploadsRoot` and outside `assessment-assets`.
  - `privateAsset.controller.ts`: Also enforces `fs.realpathSync` containment inside `uploads/assessment-assets` before `res.sendFile(realPath)`.
- **Verified Blocked Attacks:** `/uploads/./assessment-assets/<uuid>.png`, `/%2e/assessment-assets/<uuid>.png`, `/%252e/...`, `/ASSESSMENT-ASSETS/...`, `/assessment-assets./...`, `/../secret.png`, `/\assessment-assets\...`, `/.env`.

### B. Cloud Storage Strategy (R2 / Supabase)
- **`services/course-service/src/services/storage.adapter.ts:229-298`:**
  - For `keyPrefix === 'assessment-assets'`, `uploadBuffer` **NEVER returns a public R2 or Supabase URL**; it returns `/uploads/assessment-assets/<safeBasename>` routed exclusively through `verifyToken` + `serveAuthorizedAssessmentAsset`.
  - Added `fetchPrivateCloudAssetBuffer(storageKey)` to proxy cloud objects server-side after institution/role/enrollment verification (`privateAsset.controller.ts:86-98`). Never falls back to a public URL.
- **Deferred Limitation:** Existing objects previously uploaded to a public R2/Supabase bucket remain public until bucket privacy is changed and legacy objects are migrated under separate production/ops authorization.

### C. `TemporaryAsset` Ownership & Upload Pipeline
- Upload pipeline (`assessment.routes.ts:20,46` -> `imageUploadMiddleware` -> `validateImageSignature` + `validateMagicBytes` -> `uploadBuffer` -> `generateSafeStorageFilename`) verified end-to-end.
- `linkQuestionAssetsToAssessment` (`assessment.controller.ts:1342-1371`): Requires `deletedAt: null, assessmentId: null`, blocking hijacking of any already-linked assessment asset.
- `deleteQuestionAsset` (`assessment.controller.ts:1480-1525`): Fails closed (`403`) on unlinked drafts (`assessmentId: null`) and enforces `institutionId` + canonical `isPrimaryManager` or owning `TEACHER` on linked assets.
- `getAssessmentAssets` & `cleanupAssessmentAssets`: Enforce `institutionId` + canonical `isPrimaryManager` / ownership.
- **Deferred Schema Limitation (Adversarial Finding #2):** Because `TemporaryAsset` lacks `institutionId`/`uploaderId` until Phase 2, an unlinked draft UUID could theoretically be claimed during the brief pre-save window if leaked; Phase 2 must add `institutionId` + `uploaderId` columns.

---

## 2. `/api/assessments` Tenant Isolation (`SEC-02` — `INDEPENDENTLY VERIFIED`)

- **Router Hardening (`services/course-service/src/routes/assessment.routes.ts`):**
  - Mounted `tenantContextMiddleware({ requireTenant: true })` on all registered-user endpoints and `requireTenantForRegisteredUsers` on attempt/review routes that also support external/guest exam sessions.
- **Controller Hardening (`services/course-service/src/controllers/assessment.controller.ts`):**
  - Enforced authoritative `institutionId`, canonical `isPrimaryManager`, course ownership, and answer-key sanitization across `validateEnrollment`, `enforceAssessmentTeacherFinancialAccess`, `getAllAssessments`, `getAssessment`, `startAssessment`, `getAssessmentReview`, `getAssessmentResults`, `getStudentAssessments`, `getParentChildAssessments`, `createAssessment`, `updateAssessment`, `deleteAssessment`, `getExternalResults`, `getAllExternalAttempts`, `deleteQuestionAsset`, `getAssessmentAssets`, and `cleanupAssessmentAssets`.
- **Adversarial Review Finding #1 Closed:**
  - Adversarial review caught that guest/external token scoping in `course-service/src/middlewares/auth.middleware.ts:135,147` used `req.originalUrl.includes(targetId)` (which included query strings like `?x=<assessmentA>`).
  - **Fixed:** Replaced with pathname-only segment matching (`cleanPath.split('/').includes(targetId)`) AND enforced `scopedTokenAssessmentId === assessmentId` inside `validateEnrollment` (`assessment.controller.ts:56-62`). Verified by regression tests in `phase1_8_security_remediation.test.ts`.
