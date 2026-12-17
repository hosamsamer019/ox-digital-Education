# Phase 1.5 — Runtime Behavioral Security Test Matrix

**Test Type Classification:** All 5 security suites execute **real Express controllers, route handlers, auth middlewares, payment providers, and storage adapters** against mocked Prisma (`db`) and in-memory Redis (zero static `fs.readFileSync` string-matching tests remain; zero persistent DB writes).

| Suite | Test Objective | Role / Synthetic Input | Expected | Actual | Result |
|---|---|---|---|---|---|
| `analytics-service` | SEC-01: Non-primary ADMIN & missing `institutionId` denied | `ADMIN (isPrimaryManager: false)` / `institutionId: null` | `403` | `403` | **PASS** |
| `analytics-service` | SEC-01: `getAdminAnalytics` scopes all queries to `institutionId` | `PM (inst-A)` | `200`, all `where` include `inst-A` | `200`, verified | **PASS** |
| `analytics-service` | SEC-01: `getStudentReport` denies cross-tenant & excludes `password` + `exam.questions` + `homework.questions` | `PM (inst-A)` -> `stu-B` / `stu-A` | `404` cross-tenant; `200` with safe `select` | `404` / `200`, verified | **PASS** |
| `analytics-service` | SEC-01: `getParentAnalytics` scopes to `institutionId` & excludes `password` | `PARENT (inst-A)` | `200`, safe `select` | `200`, verified | **PASS** |
| `analytics-service` | SEC-01: `getAIStats`, `getRiskAnalytics`, `getAcademicAssessmentController` enforce `institutionId` | `PM (inst-A)` | `200` / `404` cross-tenant | Verified | **PASS** |
| `analytics-service` | SEC-04: `verifyToken` rejects `video-stream`/`video-ticket` JWT | Video ticket in Bearer header | `401` | `401` | **PASS** |
| `analytics-service` | SEC-03: `stripeWebhook` fails closed (`503`) without secrets & rejects non-Buffer body (`400`) | Missing env / JSON object body | `503` / `400` | `503` / `400` | **PASS** |
| `analytics-service` | SEC-10: `verifyToken` rejects revoked user session via `revokeAllUserSessions` | Token `iat` before revocation | `401 SESSION_REVOKED` | `401 SESSION_REVOKED` | **PASS** |
| `auth-service` | SEC-04: `verifyToken` rejects video-stream tickets | Video ticket in Bearer | `401` | `401` | **PASS** |
| `auth-service` | SEC-08: `login()` embeds `mustChangePassword: true`; `verifyToken` rejects deleted account | `ACCOUNTANT (mustChangePassword: true)` / deleted user | `200` JWT has claim; `401` deleted | Verified | **PASS** |
| `auth-service` | SEC-09: `acceptInvitation` sets `ADMIN`+`isPrimaryManager: true`, rejects concurrent reuse (`409`), rejects cross-institution existing user (`409`) | New user / race `count: 0` / existing user in `inst-OTHER` | `200` / `409` / `409 CROSS_INSTITUTION_USER_CONFLICT` | Verified | **PASS** |
| `auth-service` | SEC-10: `resetPassword` blocks deleted account, clears `mustChangePassword`, revokes prior refresh tokens | Deleted user / active user + old refresh token | `400` / `200` -> `401` on refresh | Verified | **PASS** |
| `user-service` | SEC-04: `verifyToken` rejects video-stream tickets | Video ticket in Bearer | `401` | `401` | **PASS** |
| `user-service` | SEC-06: Runtime `GET /profile` handler excludes `password` via explicit `select` | Authenticated user invoking router handler | `200`, `select.password === undefined` | Verified | **PASS** |
| `user-service` | SEC-10: `verifyToken` rejects revoked sessions | Revoked user token | `401 SESSION_REVOKED` | `401 SESSION_REVOKED` | **PASS** |
| `user-service` | SEC-07: `POST /notifications` denies cross-institution recipient (`403`) & allows same-institution PM (`201`) | `PM (inst-A)` -> UUID in `inst-B` / `inst-A` | `403` / `201` | `403` / `201` | **PASS** |
| `user-service` | SEC-07: `GET /users` scopes `TEACHER` to self + own students | `TEACHER (inst-A)` | `200`, `OR` scoped to teacher | Verified | **PASS** |
| `user-service` | SEC-10 & SEC-07: `updateUser` rejects missing/wrong `currentPassword` (`400`/`403`) & cross-tenant `centerGroupId` (`403`) | Self password update / PM cross-tenant group | `400` / `403` / `403` | `400` / `403` / `403` | **PASS** |
| `ai-service` | SEC-04: `verifyToken` rejects `type: 'video-ticket'` | Video ticket in Bearer | `403` | `403` | **PASS** |
| `ai-service` | SEC-10: `verifyToken` rejects revoked user session via `revokeAllUserSessions` | Revoked token | `401 SESSION_REVOKED` | `401 SESSION_REVOKED` | **PASS** |
| `ai-service` | SEC-07: Runtime Express `/api/ai/analytics` & `/api/ai/metrics` enforce `isPrimaryManager`, `institutionId`, empty cross-tenant `recent` | Non-PM ADMIN / null inst / PM `inst-A` | `403` / `403` / `200` scoped | Verified | **PASS** |
| `course-service` | SEC-02: `getAllExams`, `getExamsByCourse`, `getExamDetails`, `getAllHomeworks`, `createExam`, `deleteExam`, `deleteHomework`, `getHomeworkDetails` enforce `institutionId`, isolate submissions, strip answers & `explanation` | Cross-tenant PM, `ACCOUNTANT`, `ONLINE_STUDENT` | `403`/`404` denied; `200` sanitized & isolated | Verified | **PASS** |
| `course-service` | SEC-03: Paymob missing secret (`503`), forged sig (`400`, 0 DB writes), real nested `obj.order = { id }` HMAC (`200` atomic `updateMany`), cross-tenant `courseId` (`403`) | Synthetic Paymob payloads + student `inst-A` -> `c-B` | `503` / `400` / `200` / `403` | Verified | **PASS** |
| `course-service` | SEC-04: Isolated video secret; `verifyToken` blocks `?x=/stream&token=<JWT>` spoofing (`401`) & blocks Bearer JWT on `/lessons/l1/stream` (`401`) | Ordinary API JWT via query spoof & Bearer on stream | `401` / `401 INVALID_VIDEO_TICKET` | Verified | **PASS** |
| `course-service` | SEC-05: `generateSafeStorageFilename`, `validateMagicBytes`, AND real `storage.adapter.uploadBuffer` reject HTML spoofed as `image/png` | `evil.html` with `image/png` MIME | Rejects with magic-bytes error | Verified | **PASS** |
| `course-service` | SEC-07: `QuestionBank` denies non-PM ADMIN, cross-tenant delete, and null `institutionId` delete (fail-closed) | `PM (inst-A)` -> `q-B` / `q-null` | `403` / `403` | `403` / `403` | **PASS** |
