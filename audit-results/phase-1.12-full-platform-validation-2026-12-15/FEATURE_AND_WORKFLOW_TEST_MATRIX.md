# Feature & Workflow Test Matrix (Phase 1.12)

| Domain | Workflow | Verification Layer | Result | Notes |
|---|---|---|---|---|
| Auth | All 6 active roles login (`PRIMARY_MANAGER`, `ACCOUNTANT`, `TEACHER`, `ONLINE_STUDENT`, `CENTER_STUDENT`, `PARENT`) | Live HTTP + Real Postgres (`5436`) | **PASS (8/8)** | Includes Institution B cross-tenant accounts |
| Auth | Boundary rejections (`nonPmAdmin`, `legacyPm`, `disabledStudent`, wrong password) | Live HTTP + Real Postgres | **PASS (4/4)** | All return HTTP `401` |
| Auth / Redis | Refresh-token atomic rotation replay blocking | Live HTTP + Real Redis (`6386`) | **PASS** | 1st refresh `200`, 2nd replay `401` |
| Auth / Redis | Cross-service logout access-token revocation | Live HTTP + Real Redis (`4001/4002/4004/4005`) | **PASS** | Fixed in Phase 1.12 (`auth.controller.ts:237-253`); all 4 services return `401` |
| Auth | Password reset & change-password revocation ordering | Vitest behavioral (`auth-service`) | **PASS (9/9)** | Fail-closed `503` when Redis unavailable |
| Courses | Paid course direct enroll bypass (`POST /api/courses/:id/enroll`) | Live HTTP + Real Postgres + Vitest | **PASS** | Fixed (`PAY-02`): returns `402 PAYMENT_REQUIRED`, zero DB enrollment |
| Courses | Free course direct enroll (`price === 0`) | Live HTTP + Real Postgres | **PASS** | Returns `201` and creates `CourseEnrollment` |
| Courses | Cross-institution enrollment denial | Live HTTP + Real Postgres | **PASS** | Returns `403` |
| Payments | `course-service` Stripe `payment_intent.succeeded` -> `COMPLETED` + `CourseEnrollment` | Live HTTP + Real Prisma/Postgres | **PASS** | Fixed (`PAY-01`): zero `PrismaClientValidationError` |
| Payments | `analytics-service` Stripe `payment_intent.succeeded` -> `COMPLETED` + `CourseEnrollment` | Live HTTP + Real Prisma/Postgres | **PASS** | Fixed (`PAY-03`) |
| Payments | Delayed `payment_failed` after `COMPLETED` | Live HTTP + Real Postgres | **PASS** | Status stays `COMPLETED` |
| Payments | Paymob uncaptured `is_auth` stays `PENDING`, forged HMAC rejected `400` | Live HTTP + Real Postgres + Vitest | **PASS** | Fixed (`PAY-07`) |
| Payments | Fawry `UNPAID` stays `PENDING`, minor-unit `paymentAmount` check | Vitest behavioral | **PASS** | Official Fawry V2 docs still deferred |
| Payments | Refunds & voids (`REFUNDED`, `VOIDED`) | Static + Policy Audit | **BLOCKED (Policy)** | Requires owner decision (`POL-01..POL-07`) + Phase 2A schema |
| Assessments | Unenrolled student blocked from listing paid course assessments | Live HTTP + Real Postgres + Vitest | **PASS** | Fixed (`PAY-05`) |
| Assessments | Enrolled student sees assessment with `correctAnswer` stripped | Live HTTP + Real Postgres | **PASS** | Answer key absent |
| Assessments | Expiry (`403 ASSESSMENT_EXPIRED`), atomic double-submit, `lessonId` ownership | Vitest behavioral (`course-service`) | **PASS** | Covered in `phase1_10_security_closure.test.ts` |
| Analytics | Cross-tenant admin revenue isolation & no password hashes | Live HTTP + Real Postgres + Vitest | **PASS** | Inst B manager sees `totalRevenue === 0` |
| Analytics | Parent analytics without password hashes | Live HTTP + Real Postgres + Vitest | **PASS** | `200`, zero password hashes |
| Accounting / BRD | Dual-control reversals, cashbox scoping, fee pricing | Vitest behavioral (`user-service`) | **PASS (16/16)** | Mocked behavioral suite |
| AI Service | Teacher-scoped financial gating & institution metrics isolation | Vitest behavioral (`ai-service`) | **PASS (10/10)** | Mocked AI provider |
| Storage | Private assessment assets path traversal & lazy adapter init | Vitest behavioral (`course-service`) | **PASS** | Mocked/local storage |
| Frontend UI | Vite dev server availability (`http://127.0.0.1:5173/`) | Live HTTP | **PASS** | HTTP `200` |
| Frontend UI | Financial UI & auth jsdom component tests | Vitest jsdom | **PASS (12/12)** | `Phase1FinancialUiRemediation` (4), `FirstLoginPasswordChange` (6), `AuthContext` (2) |
| Frontend UI | Live Chrome visual / RTL / responsive mobile check | Browser subagent | **BLOCKED** | Chrome Remote Debugging `DevToolsActivePort` not active on host |
