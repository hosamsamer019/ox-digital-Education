# OX-DIGITAL Education — Phase 1.7 Private Asset & Video/Auth Security Assessment

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Authorized Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Scope:** Independent Read-Only Audit of Objective C (Private Assessment Assets & Filesystem Security — `SEC-05`) and Objective D (Video, Authentication & Session Security — `SEC-04`, `SEC-08`, `SEC-09`, `SEC-10`)

---

## 1. Objective C — Private Asset & Filesystem Security (`SEC-05` — **`NOT VERIFIED`**)

### Critical & High Findings

1. **[C-01] CRITICAL — Direct Unauthenticated Static Bypass via `/uploads/./assessment-assets/<uuid>.<ext>`**
   - **Locations:** `services/course-service/src/index.ts:44-81`; verified against `node_modules/send/index.js:529, 924-929`.
   - **Exact Exploit Path:**
     1. `GET /uploads/./assessment-assets/<uuid>.png` (or `/uploads/%2e/assessment-assets/<uuid>.png`) does NOT match `app.get('/uploads/assessment-assets/:filename', verifyToken, serveAuthorizedAssessmentAsset)` (`L44`).
     2. Request falls through to `app.use('/uploads', ...)` (`L49`).
     3. `decodedPath` is `/./assessment-assets/<uuid>.png`: contains no `..`, `\0`, or `\\` (`L53`).
     4. `normalizedSubpath = decodedPath.replace(/^\/+/, '').toLowerCase()` equals `./assessment-assets/<uuid>.png`, which fails both `=== 'assessment-assets'` and `.startsWith('assessment-assets/')` (`L57-60`).
     5. `path.resolve(uploadsRoot, './assessment-assets/<uuid>.png')` resolves inside `uploadsRoot` (`L61-64`) with allowed extension `.png` (`L66-69`).
     6. `express.static` (`send`) strips `.` (`send/index.js:529`) and `containsDotFile` (`L927`) only blocks `part.length > 1 && part[0] === '.'`.
     7. **Result:** Private assessment images — including unlinked draft `TemporaryAsset` files — are served with **HTTP 200 without authentication or tenant checks**.
   - **Required Fix:** Enforce the private-directory block on the **resolved** path (`resolved === privateDir || resolved.startsWith(privateDir + path.sep)`) and relocate private `assessment-assets` outside the public `uploads` static root.

2. **[C-02] HIGH — Cloud Storage (`r2`/`supabase`) Returns Public URLs for Private Assessment Assets**
   - **Location:** `services/course-service/src/services/storage.adapter.ts:229-265`.
   - **Impact:** When `activeBackend` is `'r2'` or `'supabase'`, `uploadBuffer(..., 'assessment-assets')` returns a direct public R2 or Supabase public URL, bypassing `serveAuthorizedAssessmentAsset` completely in production.

3. **[C-03] HIGH — Cross-Tenant `TemporaryAsset` Re-Linking, Deletion & Enumeration**
   - **Location:** `services/course-service/src/controllers/assessment.controller.ts`:
     - `linkQuestionAssetsToAssessment` (`L1115-1141`): `temporaryAsset.updateMany` matches `id`/`storageKey` without requiring `assessmentId: null` or creator/institution ownership — a teacher can hijack another institution's asset into their own assessment and download it legitimately.
     - `deleteQuestionAsset` (`L1244-1281`): Any `TEACHER`/`ADMIN` can delete any draft asset (`assessmentId: null`), and any cross-tenant or non-primary `ADMIN` can delete any linked asset (`L1262` checks only `userRole !== 'ADMIN'`).
     - `getAssessmentAssets` (`L1286-1316`) & `validateEnrollment` (`L34`): Any `ADMIN` across any institution can enumerate `storageKey`/`url` metadata.

4. **[C-04] LOW/MEDIUM — Missing Symlink Boundary Verification (`fs.realpathSync`)**
   - **Locations:** `privateAsset.controller.ts:87-91`, `course-service/src/index.ts:61-64`. Both check `path.resolve` only without `fs.realpathSync`.

### Objective C — 15-Point Verification Checklist

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | No unprotected static mounts across services | **PARTIAL** | Only `course-service` mounts `express.static`; `user`/`auth`/`ai`/`analytics` have none — but `course-service` `/uploads` leaks private assets via `C-01`. |
| 2 | Direct path access cannot bypass auth controller | **FAIL** | Bypassed via `/uploads/./assessment-assets/<uuid>.<ext>` (`C-01`) and public R2/Supabase URLs (`C-02`). |
| 3 | Server-side `institutionId` | **PASS** | `privateAsset.controller.ts:26-32` uses DB-validated `req.tenantContext`/`req.user`. |
| 4 | Authoritative metadata ownership | **PARTIAL** | `privateAsset.controller.ts:35-53` passes; `assessment.controller.ts` link/delete/list fail (`C-03`). |
| 5 | Student/Teacher permissions | **PASS** | `privateAsset.controller.ts:64-84` enforces PM/Teacher/Student; note `PARENT` fails closed (`404`) because `checkUserEnrollment` queries `studentId: parentId`. |
| 6 | Course enrollment checks | **PASS** | `checkUserEnrollment` (`enrollment.ts:154-156`) checks DB user, institution, `PUBLISHED`, financial status, enrollment. |
| 7 | Uniform cross-tenant denial | **PASS** | `privateAsset.controller.ts:56-84` returns uniform `404 Asset not found`. |
| 8 | Missing metadata fails closed | **PASS** | `!asset || !asset.assessment || !asset.assessment.course` -> `404`. |
| 9 | Draft `TemporaryAsset` guessing/fail-closed | **FAIL** | `serveAuthorizedAssessmentAsset` returns `404` when `assessmentId: null`, **but** `C-01` serves drafts with `200` and `C-03` allows cross-tenant deletion/re-linking. |
| 10 | Path traversal prevented | **PASS** | UUID regex (`privateAsset.controller.ts:20`) and `..` check (`index.ts:53`). |
| 11 | Encoded traversal prevented | **PARTIAL** | `%2e%2e` and `%252e%252e` blocked; single-dot `%2e` bypasses private-dir guard (`C-01`). |
| 12 | Symlink / filesystem boundary | **GAP** | Uses `path.resolve` without `fs.realpathSync` (`C-04`). |
| 13 | Safe filename generation | **PASS** | `MIME_TO_SAFE_EXT` + `randomUUID()` (`upload.middleware.ts:76-96`, `storage.adapter.ts:226,303`). |
| 14 | MIME & magic-byte validation wired | **PASS** | Wired in `assessment.routes.ts:9,35` -> `imageUploadMiddleware` -> `validateImageSignature` + `validateMagicBytes` -> `uploadBuffer`. |
| 15 | Safe response headers (anti-XSS/nosniff) | **PASS** | `nosniff`, `CSP: default-src 'none'; sandbox`, `Cache-Control: private, no-store`, `CORP: same-site` (`privateAsset.controller.ts:93-96`). |

---

## 2. Objective D — Video, Authentication & Session Security

### Critical & Medium Findings

1. **[D-01] CRITICAL (`SEC-10` — `REGRESSION DETECTED`) — `initRedis()` Missing in 4 of 5 Services**
   - **Locations:** `services/auth-service/src/index.ts:35` (ONLY caller) vs `services/{course,user,ai,analytics}-service/src/index.ts` (ALL missing `initRedis()`) vs `packages/shared/src/redis.ts:4, 91-132`.
   - **Production Impact:** `redisClient` stays `null` in `course`, `user`, `ai`, and `analytics` services. `isSessionRevokedForUser` throws `Error('Redis is required in production...')` (`redis.ts:125`) on every request -> `verifyToken` returns HTTP 401 -> **100% production auth outage** across 4 services & Socket.IO.
   - **Non-Production Impact:** Silently falls back to each service's isolated empty `memoryUserRevokedBefore` Map -> returns `false` -> password reset/change revocations written by `auth-service` are **never enforced** by the other 4 services.

2. **[D-02] MEDIUM (`SEC-04` — `PARTIALLY VERIFIED`) — Case-Sensitivity Bypass on `/lessons/:id/(stream|hls)`**
   - **Locations:** `services/course-service/src/middlewares/auth.middleware.ts:35`; `services/course-service/src/controllers/course.controller.ts:1819, 2000`.
   - **Mechanics:** Express matches routes case-insensitively, so `/api/courses/lessons/:id/STREAM` or `/HLS` routes to `streamLessonVideo`/`streamLessonHls`. Because `auth.middleware.ts:35` omits the `/i` regex flag, `isStreamingEndpoint` evaluates to `false`, allowing an **ordinary API Bearer JWT** to pass `verifyToken` and stream video/HLS.
   - **Verified Safe Cases:** Query-string spoofing (`?x=/lessons/1/stream&token=...`), trailing slashes (`/stream/`), `%2f` encoding, and double-encoding (`%252f`) are all handled safely (`auth.middleware.ts:24-35`).

3. **[D-03] LOW/MEDIUM (`SEC-08`) — `auth-service` Middleware Consistency**
   - `services/auth-service/src/middlewares/auth.middleware.ts:62-69`: `checkRole` does not enforce `isPrimaryManager` (unused in `auth.routes.ts` today). `verifyToken` exempts `mustChangePassword` intentionally for `/me` and `/change-password` only.

### Objective D — Verification Summary
- **Production `VIDEO_TOKEN_SECRET` validation (`videoToken.service.ts:19-45`):** **PASS** — Fails closed in production when missing, `< 16` chars, or `=== JWT_SECRET`; uses HMAC-SHA256 domain separation in non-production.
- **Video ticket rejected as API JWT:** **PASS** across all 5 HTTP services + Socket.IO (`purpose === 'video-stream' || type === 'video-ticket'`).
- **API JWT rejected as Video ticket:** **PARTIAL** — Blocked on lowercase `/stream`/`/hls`, bypassed on uppercase `/STREAM`/`/HLS` (`D-02`).
- **`mustChangePassword` & deleted/disabled accounts (`SEC-08`):** **PASS** across all 5 HTTP services + Socket.IO via `verifyAuthoritativeAccountState`.
- **Password-changing revocation hooks (`SEC-10`):** All 4 mutation paths (`resetPassword`, `changePassword`, existing-user `acceptInvitation`, `updateUser` password & `parentPassword`) call `revokeAllUserSessions`, **but** runtime cross-service enforcement is **BROKEN** by `D-01`.
- **`acceptInvitation` (`SEC-09`):** **PASS** — Atomic claim, single PM binding, cross-tenant/deleted/existing-PM rejection verified (`auth.controller.ts:676-867`).
