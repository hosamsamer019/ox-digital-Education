# Phase 2.6.1 — Source Change Manifest

All modifications were strictly source-only (zero Prisma schema changes, zero migrations, zero `.env` edits, zero Git mutations).

## Created Files (3)
1. `packages/shared/src/financialAccess.ts` — Single authoritative financial access resolver (`POLICY 01` / `C-1`).
2. `services/course-service/phase2_6_1_financial_security.test.ts` — Phase 2.6.1 course/socket/refund/pricing/exam security test suite (`5/5 PASS`).
3. `services/user-service/test/phase2_6_1_financial_governance.test.ts` — Phase 2.6.1 financial governance/SoD/activation test suite (`4/4 PASS`).

## Modified Files (17)
1. `packages/shared/src/index.ts` — Exported `financialAccess.js`.
2. `services/course-service/src/utils/enrollment.ts` — Delegated `isTeacherScopedStudentAccessAllowed` to `resolveAuthoritativeFinancialAccess`.
3. `services/course-service/src/middlewares/auth.middleware.ts` — Delegated `verifyToken` student financial gate to `resolveAuthoritativeFinancialAccess` across all 3 student roles.
4. `services/course-service/src/socketAuth.ts` — Enforced financial access at handshake before joining `course:*` rooms + added `recheckSocketFinancialAccess`.
5. `services/course-service/src/index.ts` — Wired `recheckSocketFinancialAccess` on `socket.use(...)` and 60s `setInterval` cleared on `disconnect`.
6. `services/ai-service/src/middlewares/auth.middleware.ts` — Delegated `evaluateAiFinancialAccess` and `verifyToken` (all 3 student roles) to `resolveAuthoritativeFinancialAccess`.
7. `services/course-service/src/controllers/course.controller.ts` — Enforced `POLICY 08` pricing authority on `createCourse`/`updateCourse` and `H-4` full-payment & financial access checks on `enrollCourse`.
8. `services/course-service/src/controllers/exam.controller.ts` — Enforced `checkUserEnrollment` on `syncAttempt` and `reportViolation` (`H-4`).
9. `services/course-service/src/controllers/assessment.controller.ts` — Enforced academic eligibility + financial access on free-course auto-enrollment (`H-4`).
10. `services/course-service/src/controllers/payment.controller.ts` — Added idempotent `REFUNDED`/`VOIDED`/`CHARGEBACK` enrollment revocation (`C-4` / `POLICY 07`).
11. `services/analytics-service/src/controllers/stripe.webhook.ts` — Added idempotent `charge.refunded`/`charge.dispute.created` enrollment revocation under unified `stripe-pay:` lock (`C-4` / `POLICY 07`).
12. `services/user-service/src/controllers/user.controller.ts` — Set `financialAccessStatus: 'LOCKED'` on new `CENTER_STUDENT` accounts (`POLICY 04`).
13. `services/user-service/src/controllers/accounting/collections.controller.ts` — Atomic idempotency & `FinancialAuditEvent` inside `$transaction`; deferred Accountant obligation allocation & reactivation; added `approveCollection`; flipped `requestReversal`/`reviewReversal` SoD (`C-2`, `H-1`, `H-2`, `POLICY 03`, `POLICY 05`).
14. `services/user-service/src/controllers/accounting/cashbox.controller.ts` — Blocked Accountant overwrite of existing daily reconciliation (`409`) + atomic `FinancialAuditEvent` (`H-1`).
15. `services/user-service/src/routes/accounting.routes.ts` — Mounted `/collections/:id/approve` (`requirePrimaryManager`); fixed reversal route roles (`POLICY 03`, `POLICY 05`).
16. `services/user-service/src/services/brdSubscription.service.ts` — CSPRNG passwords + `mustChangePassword` (`H-3`); `LOCKED` initial `CENTER_STUDENT` (`POLICY 04`); `PENDING_APPROVAL` + Institutional ledger mirroring (`POLICY 02`, `POLICY 03`); `approveSubscriptionPayment` full-arrears check (`POLICY 06`); `requestBrdPaymentCancellation` & `reviewBrdPaymentCancellation` (`POLICY 05`, `C-4`).
17. `services/user-service/src/controllers/brdSubscription.controller.ts`, `services/user-service/src/routes/brdSubscription.routes.ts`, `services/user-service/src/jobs/brdDailyLock.scheduler.ts`, `services/user-service/src/services/monthlyFeeAccessControl.service.ts` — Unified resolver, new approval/cancel-request routes, forwarded `idempotencyKey`/`institutionId`, PG advisory lock + `CENTER_STUDENT`-only scope on daily scheduler, and `LOCKED -> ACTIVE` on explicit `'MANAGER_COLLECTION_APPROVAL'`.
