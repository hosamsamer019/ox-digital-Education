# Security Regression Tests Inventory — Phase 1 Remediation

All newly authored security regression suites use **pure in-memory Vitest mocks (`vi.mock`)** with **zero database writes**, **zero external network calls**, and **zero mutations to existing user uploads or persistent state**.

| Suite File | Findings Covered | Test Count | Key Assertions |
|---|---|---:|---|
| `services/analytics-service/test/sec01_sec03_sec04_analytics_security.test.ts` | SEC-01, SEC-03, SEC-04 | 7 | Non-primary admin & missing tenant denied (403); all queries scoped to `institutionId`; cross-tenant student report denied (404); explicit `select` excludes `password`; video ticket rejected (401); Stripe missing secrets (503) & non-Buffer body (400). |
| `services/auth-service/test/sec04_sec08_sec09_sec10_auth_security.test.ts` | SEC-04, SEC-08, SEC-09, SEC-10 | 4 | Video ticket rejected (401); `login()` embeds `mustChangePassword: true`; deleted account rejected by `verifyToken`; `acceptInvitation` sets `ADMIN` + `isPrimaryManager: true` atomically and rejects concurrent reuse (409); `resetPassword` blocks deleted account, clears `mustChangePassword`, and revokes prior refresh tokens (401). |
| `services/user-service/test/sec04_sec06_sec07_sec10_user_security.test.ts` | SEC-04, SEC-06, SEC-07, SEC-10 | 5 | Video ticket rejected (401); `GET /profile` uses explicit `select` without `password`; `POST /notifications` denies cross-institution recipient (403) and allows same-institution PM (201); `GET /users` scopes `TEACHER` to self + own students; `updateUser` self password change requires valid `currentPassword` (400/403). |
| `services/ai-service/test/sec07_ai_analytics_isolation.test.ts` | SEC-07 | 2 | `/api/ai/analytics` enforces `isPrimaryManager` + fail-closed `institutionId` and scopes all `chatMessage`/`chatSession` queries. |
| `services/course-service/sec02_sec03_sec04_sec05_sec07_course_security.test.ts` | SEC-02, SEC-03, SEC-04, SEC-05, SEC-07 | 7 | `getAllExams`/`getExamsByCourse`/`getExamDetails`/`getAllHomeworks` enforce `institutionId`, deny unauthorized roles, strip answers & access codes for students; Paymob missing secret (503), forged callback (400, zero DB mutation), valid HMAC (200), cross-tenant `courseId` (403); video ticket secret isolation; upload filename & magic-byte validation; QuestionBank cross-tenant denial. |

### Existing Phase 1 Regression Suites Re-Executed (Zero Regressions)
- `services/user-service/test/phase1_financial_security.test.ts` (7 tests)
- `services/course-service/phase1_teacher_scoped_access.test.ts` (5 tests)
- `services/course-service/phase1_assessment_access.test.ts` (3 tests)
- `services/ai-service/test/phase1_ai_access.test.ts` (4 tests)
- `apps/frontend/src/app/test/Phase1FinancialUiRemediation.test.tsx` (4 tests)
