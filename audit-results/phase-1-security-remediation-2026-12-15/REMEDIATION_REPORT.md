# OX-DIGITAL Education — Phase 1 Critical & High Security Remediation Report

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Authorized Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Branch / Baseline HEAD:** `main` / `596513b64e7ee6c135cb331f0e43a3af77283865`  
**Scope:** Local source-code security remediation for all 3 CRITICAL and 7 HIGH findings (`SEC-01` through `SEC-10`) documented in `audit-results/full-audit-2026-12-15/AUDIT_REPORT.md`, with zero database, schema, migration, `.env`, dependency, or Git mutations.

---

## Executive Remediation Status Matrix

| Finding | Severity | Summary | Status | Regression Test Suite |
|---|---|---|---|---|
| **SEC-01** | CRITICAL | Analytics cross-tenant leakage & bcrypt password hash exposure | **FIXED AND VERIFIED** | `services/analytics-service/test/sec01_sec03_sec04_analytics_security.test.ts` (7/7 PASS) |
| **SEC-02** | CRITICAL | Exam & homework cross-tenant leakage & student answer exposure | **FIXED AND VERIFIED** | `services/course-service/sec02_sec03_sec04_sec05_sec07_course_security.test.ts` (7/7 PASS) |
| **SEC-03** | CRITICAL | Payment webhook forgery, unauth `FAILED` overwrite, Stripe rawBody, cross-tenant `courseId` | **FIXED AND VERIFIED** | `sec02_sec03_sec04_sec05_sec07_course_security.test.ts` + `sec01_sec03_sec04_analytics_security.test.ts` |
| **SEC-04** | HIGH | Video-stream ticket token isolation (`VIDEO_TOKEN_SECRET` / purpose separation) | **FIXED AND VERIFIED** | Verified across `auth-service`, `user-service`, `analytics-service`, `course-service` |
| **SEC-05** | HIGH | Upload hosting path traversal & Stored XSS via untrusted `originalname` extension | **FIXED AND VERIFIED** | `sec02_sec03_sec04_sec05_sec07_course_security.test.ts` |
| **SEC-06** | HIGH | User profile bcrypt password hash exposure (`GET /api/users/profile`) | **FIXED AND VERIFIED** | `services/user-service/test/sec04_sec06_sec07_sec10_user_security.test.ts` (5/5 PASS) |
| **SEC-07** | HIGH | Cross-tenant leaks in `/api/ai/analytics`, `question.controller`, `POST /notifications`, `GET/POST /users` | **FIXED AND VERIFIED** | Verified across `ai-service`, `course-service`, `user-service` |
| **SEC-08** | HIGH | `mustChangePassword` JWT consistency & Socket.IO authoritative DB/role verification | **FIXED AND VERIFIED** | `services/auth-service/test/sec04_sec08_sec09_sec10_auth_security.test.ts` + `course-service/src/index.ts` |
| **SEC-09** | HIGH | Primary Manager invitation role mismatch & atomic `$transaction` TOCTOU fix | **FIXED AND VERIFIED** | `services/auth-service/test/sec04_sec08_sec09_sec10_auth_security.test.ts` |
| **SEC-10** | HIGH | Password reset session revocation (Redis) & self-service `currentPassword` verification | **FIXED AND VERIFIED** | `auth-service` + `user-service` security regression tests |

---

## Detailed Finding-by-Finding Remediation

### SEC-01 (CRITICAL) — Analytics Tenant Isolation & Password Hash Exposure
- **Root Cause:** 7 endpoints in `services/analytics-service/src/controllers/analytics.controller.ts` lacked `institutionId` filters and `isPrimaryManager` enforcement; `getStudentReport` and `getParentAnalytics` used Prisma `include` without `select`, returning raw bcrypt `password` hashes.
- **Files Modified:**
  - `services/analytics-service/src/controllers/analytics.controller.ts`
  - `services/analytics-service/src/middlewares/auth.middleware.ts`
  - `services/analytics-service/src/routes/analytics.routes.ts`
- **Exact Remediation:**
  - Added fail-closed `resolveAuthoritativeInstitutionId(req)` deriving institution exclusively from validated `req.tenantContext` / `req.user`.
  - Added explicit `SAFE_USER_SELECT` excluding `password` and all secret auth fields; applied across `getParentAnalytics`, `getParentChildOverview`, `getStudentReport`, `getRiskAnalytics`.
  - Scoped every query in `getAdminAnalytics`, `getParentAnalytics`, `getParentChildOverview`, `getTeacherAnalytics`, `getStudentReport`, `getRiskAnalytics`, `getAIStats`, and `getAcademicAssessmentController` to `institutionId` (+ `isPrimaryManager === true` for `ADMIN` and teacher-student links/enrollments for `TEACHER`).
  - Mounted `tenantContextMiddleware({ requireTenant: true })` on `analytics.routes.ts`.

### SEC-02 (CRITICAL) — Exam & Homework Tenant Isolation & Answer Leakage
- **Root Cause:** `exam.routes.ts` and `homework.routes.ts` omitted `tenantContextMiddleware`; `getAllExams` and `getAllHomeworks` left `whereClause = {}` for `ADMIN`/`PARENT`/`ACCOUNTANT`; `getExamsByCourse` omitted `sanitizeQuestionsForStudent()`; `getAllExams` exposed `examAccessCode`/`allowedIps` to students.
- **Files Modified:**
  - `services/course-service/src/routes/exam.routes.ts`
  - `services/course-service/src/controllers/exam.controller.ts`
  - `services/course-service/src/routes/homework.routes.ts`
  - `services/course-service/src/controllers/homework.controller.ts`
- **Exact Remediation:**
  - Mounted `tenantContextMiddleware({ requireTenant: true })` on both routers.
  - Replaced `whereClause = {}` with explicit role-scoped institution queries (`isPrimaryManager`, `TEACHER`, `STUDENT`, `PARENT`, fail-closed `403` for other roles).
  - Enforced `course.institutionId === institutionId` and `sanitizeQuestionsForStudent()` in `getExamsByCourse` and `getExamDetails`; stripped `examAccessCode`/`allowedIps` for non-staff.

### SEC-03 (CRITICAL) — Payment Webhook Integrity & Cross-Tenant Enrollment
- **Root Cause:** Paymob/Fawry fell back to empty/undefined signing secrets and non-constant-time `===`; `payment.controller.ts` mutated DB rows to `FAILED` on invalid signatures; Stripe `rawBody` was lost after global `express.json()`; `createPayment` omitted tenant validation on `courseId`.
- **Files Modified:**
  - `services/course-service/src/services/payment/payment.interface.ts`
  - `services/course-service/src/services/payment/paymob.provider.ts`
  - `services/course-service/src/services/payment/fawry.provider.ts`
  - `services/course-service/src/services/payment/stripe.provider.ts`
  - `services/course-service/src/controllers/payment.controller.ts`
  - `services/course-service/src/index.ts`
  - `services/analytics-service/src/index.ts`
  - `services/analytics-service/src/controllers/stripe.webhook.ts`
- **Exact Remediation:**
  - Fail-closed (`503 MISSING_PROVIDER_SECRET`) when Paymob/Fawry/Stripe secrets are unset.
  - Constant-time `crypto.timingSafeEqual` comparisons for Paymob HMAC-SHA512 and Fawry SHA-256.
  - Added explicit `signatureValid` flag; `handleWebhook` returns `400` and **never** mutates DB payment state on invalid/forged callbacks. Only cryptographically verified failure callbacks may mark `PENDING` payments `FAILED` (never downgrading `COMPLETED`).
  - Preserved raw `Buffer` for Stripe webhooks (`express.json({ verify })` in `course-service`; route-scoped `express.raw` before `express.json()` in `analytics-service`) + duplicate event idempotency.
  - Enforced `course.institutionId === callerInstitutionId` in `createPayment`.

### SEC-04 (HIGH) — Video Ticket Token Isolation
- **Root Cause:** 4-hour `?token=` video tickets were signed with `JWT_SECRET` and accepted as full session Bearer tokens by `auth-service`, `user-service`, and `analytics-service`.
- **Files Modified:**
  - `services/course-service/src/services/videoToken.service.ts`
  - `services/course-service/src/middlewares/auth.middleware.ts`
  - `services/auth-service/src/middlewares/auth.middleware.ts`
  - `services/user-service/src/middlewares/auth.middleware.ts`
  - `services/analytics-service/src/middlewares/auth.middleware.ts`
- **Exact Remediation:**
  - Separated video-ticket signing secret via `VIDEO_TOKEN_SECRET` (required in production; domain-separated HMAC derivation in local dev so tickets can **never** verify under `JWT_SECRET`).
  - Added distinct `purpose: 'video-stream'` + `type: 'video-ticket'` claims.
  - Restricted `?token=` query-string acceptance exclusively to `/lessons/:id/(stream|hls)` endpoints.
  - Rejected `purpose === 'video-stream' || type === 'video-ticket'` across all API `verifyToken` middlewares and Socket.IO.
  - **Environment Configuration Note (No `.env` Modified):** For production deployments, set `VIDEO_TOKEN_SECRET` (random >= 32-char secret, distinct from `JWT_SECRET`) in `services/course-service/.env`.

### SEC-05 (HIGH) — Upload Hosting & Stored XSS Prevention
- **Root Cause:** `uploadMiddleware` trusted `path.extname(file.originalname)`; `imageUploadMiddleware` had no `fileFilter`; `/uploads` served files statically without extension allowlisting, path-traversal guards, or `nosniff`/sandbox CSP headers.
- **Files Modified:**
  - `services/course-service/src/middlewares/upload.middleware.ts`
  - `services/course-service/src/index.ts`
- **Exact Remediation:**
  - Mapped extensions strictly from allowlisted MIME types (`MIME_TO_SAFE_EXT`), generating UUID filenames independent of `originalname`.
  - Exported `validateMagicBytes` for server-side binary signature inspection (JPEG/PNG/WEBP/PDF/MP4/WEBM) and added `imageFileFilter` to `imageUploadMiddleware`.
  - Hardened `/uploads` middleware to block `..`/null-byte/backslash traversal, block non-allowlisted extensions (`.html`, `.svg`, `.js`), set `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, and `Content-Disposition: attachment` for PDFs.

### SEC-06 (HIGH) — User Profile Password Hash Exposure
- **Root Cause:** `GET /api/users/profile` returned raw `db.user.findUnique({ include: ... })` including bcrypt `password`.
- **Files Modified:** `services/user-service/src/routes/user.routes.ts`
- **Exact Remediation:** Replaced `include` with explicit safe `select` excluding `password` and all sensitive authentication fields.

### SEC-07 (HIGH) — Cross-Tenant Leaks (`ai/analytics`, `question.controller`, `POST /notifications`, `GET/POST /users`)
- **Files Modified:**
  - `services/ai-service/src/index.ts`
  - `services/course-service/src/controllers/question.controller.ts`
  - `services/user-service/src/controllers/notification.controller.ts`
  - `services/user-service/src/controllers/user.controller.ts`
- **Exact Remediation:**
  - Scoped `GET /api/ai/analytics` to `req.user.institutionId` (+ `isPrimaryManager` for `ADMIN` and teacher student scope for `TEACHER`).
  - Scoped `getQuestions`/`updateQuestion`/`deleteQuestion` to `institutionId` + `isPrimaryManager` + capped pagination (`100`) and batch size (`100`).
  - Validated target recipient institution ownership (and teacher-student/parent relationship for `TEACHER`) in `POST /api/notifications`.
  - Scoped `GET /api/users` for `TEACHER` strictly to self + assigned/enrolled students; validated `branchId`, `existingParent`, `parentId`, `childId`, and `centerGroupId` belong to `targetInstitutionId` in `POST /api/users`.

### SEC-08 (HIGH) — `mustChangePassword` Consistency & Socket.IO Authorization
- **Files Modified:**
  - `services/auth-service/src/controllers/auth.controller.ts`
  - `services/auth-service/src/middlewares/auth.middleware.ts`
  - `services/course-service/src/index.ts`
- **Exact Remediation:**
  - Added `mustChangePassword` claim to `login()` access JWT.
  - Added authoritative `verifyAuthoritativeAccountState` check to `auth-service` `verifyToken`.
  - Hardened `course-service` Socket.IO `io.use` with `verifyAuthoritativeAccountState`, `mustChangePassword` rejection, `isPrimaryManager === true` enforcement for admin rooms, `isSessionRevokedForUser`, and DB-derived `institutionId`/`branchId`.

### SEC-09 (HIGH) — Invitation Role Mismatch & Atomic Transaction Safety
- **Files Modified:** `services/auth-service/src/controllers/auth.controller.ts`
- **Exact Remediation:**
  - Assigned canonical Primary Manager role `role: 'ADMIN', isPrimaryManager: true, mustChangePassword: false` (matching `login()` policy).
  - Replaced non-atomic pre-checks with conditional `updateMany` inside `db.$transaction` (`status: 'PENDING', expiresAt: { gt: now }` and `institution.primaryManagerId: null`), returning `409` on concurrent/reused attempts with zero partial state.

### SEC-10 (HIGH) — Password Reset Session Revocation & Self-Service Password Verification
- **Files Modified:**
  - `packages/shared/src/redis.ts`
  - `services/auth-service/src/controllers/auth.controller.ts`
  - `services/auth-service/src/middlewares/auth.middleware.ts`
  - `services/user-service/src/middlewares/auth.middleware.ts`
  - `services/course-service/src/middlewares/auth.middleware.ts`
  - `services/user-service/src/controllers/user.controller.ts`
- **Exact Remediation:**
  - Added Redis-backed user-level revocation timestamp (`revokeAllUserSessions` / `isSessionRevokedForUser`, no DB schema change required).
  - Updated `resetPassword` to reject deleted accounts, clear `mustChangePassword: false`, delete the reset token, and call `revokeAllUserSessions(user.id)`; updated `refreshToken` and `verifyToken` middlewares to reject tokens issued prior to revocation.
  - Enforced `currentPassword` verification (`400` if missing, `403` if wrong) on self-service password changes in `PUT /api/users/users/:id`.
