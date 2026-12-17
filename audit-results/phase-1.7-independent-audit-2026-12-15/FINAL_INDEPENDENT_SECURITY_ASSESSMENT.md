# OX-DIGITAL Education — Phase 1.7 Final Independent Security Assessment

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Authorized Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Repository / Branch / Baseline HEAD:** `https://github.com/hosamsamer019/ox-digital-Education.git` / `main` / `596513b64e7ee6c135cb331f0e43a3af77283865`  
**Audit Type:** Strictly Read-Only Independent Verification (Code-First Execution-Path Audit)

---

## 1. Executive Security Verdict

### Two Distinct Decisions (Per Section 12)

1. **Security Remediation Acceptance:** **`NOT ACCEPTED`**
2. **Operational Readiness:** **`READY FOR FURTHER LOCAL DEVELOPMENT`** *(strictly local `127.0.0.1` isolated development only — NOT ready for staging, production, or live payment activation; do NOT run `stop_server.bat`)*

### Why Phase 1.6 Cannot Be Accepted as Closed
Independent execution-path inspection uncovered **three CRITICAL security/availability gaps** and **two MEDIUM/HIGH bypasses** that passed Phase 1.6's mocked unit/behavioral test suite:

1. **CRITICAL (`SEC-10` — `REGRESSION DETECTED`):** `initRedis()` is **never called** in 4 of 5 backend services (`course-service`, `user-service`, `ai-service`, `analytics-service`). Because `isSessionRevokedForUser` (`packages/shared/src/redis.ts:110-132`) throws in `NODE_ENV === 'production'` when `redisClient === null`, this causes a **100% production authentication outage** across 4 services and Socket.IO; in non-production, each service falls back to an isolated empty in-memory map, so password-reset/change revocations written by `auth-service` are **never enforced** by the other 4 services.
2. **CRITICAL (`SEC-05` — `NOT VERIFIED`):** Private assessment assets can be retrieved **without authentication or tenant checks** via `GET /uploads/./assessment-assets/<uuid>.<ext>` (or `%2e`). `services/course-service/src/index.ts:44` only matches `/uploads/assessment-assets/:filename`, while the static guard at lines 57–60 checks string prefix `normalizedSubpath.startsWith('assessment-assets/')` instead of the resolved path, allowing `express.static` (`send`) to normalize `.` and serve the file with HTTP 200. In addition, R2/Supabase cloud storage returns public URLs (`storage.adapter.ts:229-265`) and `assessment.controller.ts` allows cross-tenant `TemporaryAsset` re-linking, deletion, and enumeration.
3. **CRITICAL (`SEC-02` — `PARTIALLY VERIFIED`):** While `/api/exams` and `/api/homework` are well-hardened, every Exam (`exam.controller.ts:329`) and Homework (`homework.controller.ts:429`) is mirrored with the **same `id` and full unsanitized `questions` (including answer keys)** into `db.assessment`. `/api/assessments` (`assessment.routes.ts` & `assessment.controller.ts`) omits `tenantContextMiddleware` and exposes cross-tenant listing (`L166-211`), unsanitized answer keys to any `ADMIN` (`L34, L201`), cross-tenant student attempt dumps (`L782-799`), and cross-tenant CRUD/asset deletion (`L833-946, L1244-1281`).
4. **HIGH (`SEC-03` — `PARTIALLY VERIFIED`):** Stripe webhook handling splits order keys across `session.id` (`cs_...` in `analytics-service/stripe.webhook.ts:86`) and `intent.id` (`pi_...` in `stripe.webhook.ts:128` and `course-service/stripe.provider.ts:55,103,115`), with no `event.id` deduplication table, no DB `@unique` on `Payment.providerOrderId`, IEEE-754 `Float` amounts, fail-open null `course.institutionId` (`payment.controller.ts:32`) and missing `verification.currency` (`L142`), and unverified Paymob spec compliance.
5. **MEDIUM (`SEC-04` — `PARTIALLY VERIFIED`):** `course-service/src/middlewares/auth.middleware.ts:35` matches `/lessons/:id/(stream|hls)` **case-sensitively** (missing `/i`), whereas Express routes case-insensitively. Sending `/lessons/:id/STREAM` or `/lessons/:id/HLS` allows an ordinary API Bearer JWT to bypass video-ticket-only enforcement.

---

## 2. Complete Independent Reassessment Matrix (`SEC-01` through `SEC-10`)

| ID | Original Severity | Phase 1.6 Claim | **Phase 1.7 Independent Verdict** | Core Reason / Remaining Gap |
|---|---|---|---|---|
| **SEC-01** | CRITICAL | INDEPENDENTLY VERIFIED | **INDEPENDENTLY VERIFIED** | All routes behind `verifyToken` + `tenantContextMiddleware({ requireTenant: true })`; `SAFE_USER_SELECT`/`SAFE_EXAM_SELECT`/`SAFE_HOMEWORK_SELECT` strip `password` and `questions`. Minor non-exploitable defense-in-depth notes below. |
| **SEC-02** | CRITICAL | INDEPENDENTLY VERIFIED | **PARTIALLY VERIFIED** | `/api/exams` & `/api/homework` hardened, **but** mirrored `/api/assessments` (`assessment.controller.ts`) lacks `tenantContextMiddleware` and leaks cross-tenant assessments, answer keys, student attempts, and CRUD/asset mutations. |
| **SEC-03** | CRITICAL | PARTIALLY VERIFIED | **PARTIALLY VERIFIED** | Raw-body signature checks & fail-closed secrets work, **but** split Stripe IDs (`cs_...` vs `pi_...`), no `event.id` table, no DB `@unique`, `Float` amounts, fail-open `course.institutionId`/currency, missing Paymob state flags & spec doc. |
| **SEC-04** | HIGH | INDEPENDENTLY VERIFIED | **PARTIALLY VERIFIED** | Video secret isolation, query-string & `%2f` checks work, **but** missing `/i` regex flag (`course-service/src/middlewares/auth.middleware.ts:35`) lets `/lessons/:id/STREAM` or `/HLS` accept ordinary Bearer JWTs. |
| **SEC-05** | HIGH | INDEPENDENTLY VERIFIED | **NOT VERIFIED** | **CRITICAL bypass (`C-01`):** `GET /uploads/./assessment-assets/<uuid>.<ext>` bypasses `serveAuthorizedAssessmentAsset` and serves private files with HTTP 200 unauthenticated. Plus public R2/Supabase URLs (`C-02`), cross-tenant `TemporaryAsset` re-link/delete/list (`C-03`), and no `fs.realpathSync` (`C-04`). |
| **SEC-06** | HIGH | INDEPENDENTLY VERIFIED | **INDEPENDENTLY VERIFIED** | Verified all user/profile serializers across `user-service` (`user.routes.ts:53-93`, `user.controller.ts`, `brdSubscription.controller.ts`) and `auth-service` (`auth.controller.ts`): explicit `select` or `sanitizeUser` excludes `password` everywhere. |
| **SEC-07** | HIGH | INDEPENDENTLY VERIFIED | **PARTIALLY VERIFIED** | AI analytics/chat, QuestionBank mutations, Notifications, and User CRUD hardened, **but** `GET /api/ai/metrics` (`ai-service/src/index.ts:401-418`) leaks unpartitioned global `AIPerformanceMonitor` metrics across all tenants; `getParentChildren` (`user.controller.ts:1041`) omits `institutionId`; `getQuestions` (`question.controller.ts:91`) creator fallback can leak on reassignment. |
| **SEC-08** | HIGH | INDEPENDENTLY VERIFIED | **INDEPENDENTLY VERIFIED** | `verifyAuthoritativeAccountState` (`packages/database/src/index.ts:123-174`), `deletedAt: null`, and `mustChangePassword` enforced across all 5 HTTP services + Socket.IO. Minor consistency note: `auth-service` `checkRole` (`auth.middleware.ts:62-69`, currently unused) omits `isPrimaryManager`. |
| **SEC-09** | HIGH | INDEPENDENTLY VERIFIED | **INDEPENDENTLY VERIFIED** | `acceptInvitation` (`auth.controller.ts:676-867`) atomically claims PENDING unexpired invite, enforces single PM on institution (`primaryManagerId: null`), assigns `ADMIN + isPrimaryManager: true`, rejects deleted/cross-institution/existing-PM users. Minor edge cases: dead `req.user` check (`L706-712`), no `institution.status` check, post-commit Redis revocation. |
| **SEC-10** | HIGH | INDEPENDENTLY VERIFIED | **REGRESSION DETECTED** | **CRITICAL (`D-01`):** `initRedis()` is ONLY called in `auth-service/src/index.ts:35` and NEVER called in `course`, `user`, `ai`, or `analytics` services. Causes 100% production auth failure in 4 services and completely disables cross-service revocation in non-production. |

**Independent Totals:** `4 INDEPENDENTLY VERIFIED` (`SEC-01`, `SEC-06`, `SEC-08`, `SEC-09`), `4 PARTIALLY VERIFIED` (`SEC-02`, `SEC-03`, `SEC-04`, `SEC-07`), `1 NOT VERIFIED` (`SEC-05`), `1 REGRESSION DETECTED` (`SEC-10`).

---

## 3. Finding-by-Finding Evidence & Bypass Analysis

### SEC-01 — Analytics and User Data Isolation (`INDEPENDENTLY VERIFIED`)
- **Enforcing Code:** `services/analytics-service/src/routes/analytics.routes.ts:26-27` (`verifyToken` + `tenantContextMiddleware({ requireTenant: true })`), `analytics.controller.ts:51-972`.
- **Safe Serialization:** `SAFE_USER_SELECT`, `SAFE_EXAM_SELECT`, `SAFE_HOMEWORK_SELECT` exclude `password` and `questions`.
- **Minor Defense-in-Depth Gaps (Non-exploitable through current routes):**
  - `services/analytics-service/src/services/academicAssessment.service.ts:21-38`: `getStudentAcademicAssessment` fails open if called without `options.institutionId`.
  - `analytics.controller.ts:649, 854, 940`: `studentTeacherLinks: { some: { teacherId: requesterId } }` omits `status: 'ACTIVE'`.

### SEC-02 — Exam and Homework Authorization (`PARTIALLY VERIFIED`)
- **Hardened Surfaces:** `exam.routes.ts:20-21`, `homework.routes.ts:20-21`, `exam.controller.ts`, `homework.controller.ts` enforce `institutionId`, course ownership, `sanitizeQuestionsForStudent`, server-side grading (`homework.controller.ts:712`), and sanitized Socket.IO payloads (`exam.controller.ts:354-357, 483-486`; `homework.controller.ts:448-451, 575-646`).
- **CRITICAL Bypass via Mirrored `/api/assessments`:**
  - `exam.controller.ts:329` and `homework.controller.ts:429` mirror every Exam/Homework with identical `id` and full `questions` (with answer keys) into `db.assessment`.
  - `services/course-service/src/routes/assessment.routes.ts` omits `tenantContextMiddleware`.
  - `assessment.controller.ts:166-211` (`GET /api/assessments`): No `institutionId` filter; any `ADMIN` receives unsanitized `questions` across all institutions (`L201`).
  - `assessment.controller.ts:34, 216-235` (`GET /api/assessments/:id`): `if (upperRole === 'ADMIN') return null;` grants any institution's `ADMIN` full access.
  - `assessment.controller.ts:782-799` (`GET /api/assessments/teacher/students/:studentId`): Cross-tenant student attempt IDOR for any `TEACHER` or `ADMIN`.
  - `assessment.controller.ts:833-946` (`POST`/`PUT`/`DELETE /api/assessments`): Cross-tenant assessment creation, modification, and deletion.
  - `assessment.controller.ts:756-777, 1066-1110, 617-750`: Cross-tenant results, PII, and IP disclosure to any `ADMIN`.
  - Minor `/api/exams` & `/api/homework` notes: `createHomework`/`updateHomework` (`L415-426, 519-532`) do not verify `lessonId` belongs to `courseId`/`institutionId`; `deleteExam` (`L875`) leaves mirrored `db.assessment` orphaned.

### SEC-03 — Payment and Webhook Security (`PARTIALLY VERIFIED`)
See full 12-point concurrency audit and 8 verdicts in `PAYMENT_AND_FINANCIAL_INTEGRITY_ASSESSMENT.md`.

### SEC-04 — Video and API Token Separation (`PARTIALLY VERIFIED`)
See full analysis in `PRIVATE_ASSET_AND_VIDEO_SECURITY_ASSESSMENT.md`. Primary remaining gap: missing `/i` flag on `course-service/src/middlewares/auth.middleware.ts:35` enabling `/lessons/:id/STREAM` & `/HLS` bypass.

### SEC-05 — Private Assessment Assets (`NOT VERIFIED`)
See full 15-point analysis in `PRIVATE_ASSET_AND_VIDEO_SECURITY_ASSESSMENT.md`. Primary blocking defect: unauthenticated static bypass via `/uploads/./assessment-assets/<uuid>.<ext>` (`course-service/src/index.ts:44-81`), plus public R2/Supabase URLs (`storage.adapter.ts:229-265`) and cross-tenant `TemporaryAsset` re-link/delete/list (`assessment.controller.ts:1115-1141, 1244-1316`).

### SEC-06 — Safe User Profile Responses (`INDEPENDENTLY VERIFIED`)
- Verified across all inspected serializers: `user.routes.ts:53-93` (`GET /profile`), `auth.controller.ts:151-215, 596-602, 851-858`, `user.controller.ts:176-233, 560, 785, 1042-1056, 1232-1247, 1307-1315, 1548-1586`, and `brdSubscription.controller.ts:1126, 1147, 2168, 2222`. Zero password-hash exposure found.

### SEC-07 — AI and Cross-Tenant Isolation (`PARTIALLY VERIFIED`)
- **Verified:** `/api/ai/analytics` (`ai-service/src/index.ts:298-394`), `/api/ai/history*` & `/api/ai/sessions*` (`L139-296`), QuestionBank mutations (`question.controller.ts:24-72, 129-276`), Notifications (`notification.controller.ts:144-221`), User CRUD (`user.controller.ts`).
- **Remaining Gaps:**
  - `GET /api/ai/metrics` (`ai-service/src/index.ts:401-418`, `monitor.service.ts:36-116`) returns global unpartitioned metrics across all institutions while wrapping `institutionId` in the response.
  - `getParentChildren` (`user.controller.ts:1040-1041`) omits `institutionId` filter.
  - `getQuestions` (`question.controller.ts:90-92`) uses `OR: [{ institutionId }, { creator: { institutionId } }]` (can leak if creator changes institution; should restrict fallback to `institutionId: null`).
  - `notification.controller.ts:181, 188` omits `status: 'ACTIVE'` on `studentTeacherLinks`.

### SEC-08 — Account State and Authentication (`INDEPENDENTLY VERIFIED`)
- `verifyAuthoritativeAccountState` (`packages/database/src/index.ts:123-174`) enforces `deletedAt: null` and fails closed on DB error across all 5 HTTP services and Socket.IO (`course-service/src/index.ts:114-208`).
- `mustChangePassword` enforced on `course`, `user`, `ai`, `analytics`, and Socket.IO; intentionally allowed on `auth-service` `/me` and `/change-password` only.

### SEC-09 — Invitations and Privilege Safety (`INDEPENDENTLY VERIFIED`)
- `acceptInvitation` (`auth.controller.ts:676-867`) atomically claims invitation (`status: 'PENDING'`, `expiresAt > now`), binds single `primaryManagerId: null`, assigns `ADMIN` + `isPrimaryManager: true`, blocks deleted/cross-institution/existing-PM users, and revokes prior sessions for existing users.

### SEC-10 — Session Revocation (`REGRESSION DETECTED`)
- All password-changing paths (`resetPassword`, `changePassword`, existing-user `acceptInvitation`, `updateUser` password & `parentPassword`) call `revokeAllUserSessions`, and all 5 HTTP services + Socket.IO + `refreshToken` call `isSessionRevokedForUser`.
- **CRITICAL Runtime Defect (`D-01`):** `initRedis()` is ONLY called in `services/auth-service/src/index.ts:35`. In `course-service`, `user-service`, `ai-service`, and `analytics-service`, `redisClient` remains `null` forever — causing 100% HTTP 401 auth outage in production and completely silent non-enforcement of cross-service revocation in non-production.
