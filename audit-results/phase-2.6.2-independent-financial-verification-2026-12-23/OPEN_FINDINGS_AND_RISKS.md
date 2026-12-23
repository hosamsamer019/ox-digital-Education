# Phase 2.6.2 — Open Findings, Risks & Owner Approval Recommendations

## 1. Remaining Source-Level Remediations Required (Before Final Acceptance)

| Priority | Severity | Finding | Exact Location |
|---|---|---|---|
| **P0** | **High (Ledger)** | `reviewBrdPaymentCancellation` never marks mirrored `Collection` (`[BRD_PAYMENT:<id>]`) as `REVERSED` and lacks `currentBalance >= amount` floor check | `services/user-service/src/services/brdSubscription.service.ts:1466-1567` |
| **P0** | **High (Activation Bypass)** | `approveCollection` does not reject mirrored BRD collections (`[BRD_PAYMENT:...]`), allowing premature `User.financialAccessStatus = 'ACTIVE'` while `SubscriptionPayment` is `PENDING_APPROVAL` | `services/user-service/src/controllers/accounting/collections.controller.ts:1153-1330` |
| **P0** | **High (Concurrency)** | Fix 5 source-level H-2 concurrency flaws: (1) check `idempotencyKey` before `branchReceiptCounter.upsert` (`brdSubscription.service.ts:871-908`), (2) lock parent `Collection` in `reviewReversal` (`collections.controller.ts:959-1008`), (3) replace session `pg_try_advisory_lock` over Prisma pool with transaction-scoped `pg_try_advisory_xact_lock` (`brdDailyLock.scheduler.ts:62`, `monthlyFeeRestriction.scheduler.ts:39`), (4) move `reconcileCashbox` check inside `$transaction` (`cashbox.controller.ts:228-245`), (5) replace `Math.random()` receipt generator with sequential counter (`collections.controller.ts:15-19`) | See `H2_CONCURRENCY_SOURCE_ASSESSMENT.md` |
| **P1** | **Medium (Access)** | Add `resolveAuthoritativeFinancialAccess` to `analytics-service/src/middlewares/auth.middleware.ts:17-98`; fix `enrollWithAdditionalTeacher` (`:322-340`) & `transferStudentTeacher` (`:444-462`) hardcoded `'ACTIVE'`; fail closed when `MonthlyFeePolicy` is unconfigured (`monthlyFeeAccessControl.service.ts:206-228`) | `analytics-service`, `brdSubscription.service.ts`, `monthlyFeeAccessControl.service.ts` |
| **P1** | **Medium (UI/API)** | Update `ProtectedRoute.tsx:23`, `AuthContext.tsx:43`, `FinancialRestrictedPage.tsx:31`, `accessControl.controller.ts:444, 502` to handle `'LOCKED'` alongside `'RESTRICTED'`; align `stripe.webhook.ts:457` lock key with `resolveStripeCanonicalIds`; remove dead `BrdSubscriptionService.cancelPayment` (`:1573-1648`) | Frontend & `user-service` / `analytics-service` |

## 2. Schema Approval Decision Table

| Schema Proposal | Verdict | Action Recommended |
|---|---|---|
| **S-02** (`CollectionStatus.PENDING_APPROVAL`) | **GENUINELY NECESSARY** | **Approve** additive enum migration + targeted backfill + report/receipt code updates. |
| **S-03** (`@@unique([provider, providerOrderId])` on `Payment`) | **GENUINELY NECESSARY** | **Approve** composite unique index after running mandatory read-only duplicate/empty-string SQL checks. |
| **S-01** (`FinancialAccessStatus.PENDING_ACTIVATION`) | **CAN BE AVOIDED** | **Defer / Skip** — `LOCKED` already enforces fail-closed security; update UI/API checks to include `'LOCKED'`. |
| **S-04** (`SubscriptionPayment.status` String → Enum) | **CAN BE AVOIDED** | **Defer / Skip** (optional hygiene only). |
