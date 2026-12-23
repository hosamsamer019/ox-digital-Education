# Phase 2.6 — Financial Data Integrity Audit

Read-only inspection of Prisma schema constraints, transaction boundaries, idempotency controls, audit trails, and race conditions across `packages/database/prisma/schema.prisma` and financial controllers/services.

---

## 1. Data Integrity Findings

| ID | Severity | Defect | Exact Location | Consequence |
|---|---|---|---|---|
| **H-2a** | **HIGH** | Idempotency TOCTOU double-credit race on `createCollection` | `collections.controller.ts:58-71, 220-374, 435-448` | `financialIdempotencyRecord` is checked *before* `$transaction` and written *after* `$transaction`. Two concurrent identical requests both commit duplicate `Collection` rows and double-increment `Cashbox.currentBalance`; the second request fails with `P2002` only after the duplicate ledger mutation commits. |
| **H-2b** | **HIGH** | Missing idempotency key & row locking on BRD `recordSubscriptionPayment` | `brdSubscription.service.ts:723-974` | Concurrent retries can double-record `SubscriptionPayment` and corrupt `StudentMonthlySubscription.amountPaid`. |
| **H-2c** | **HIGH** | Non-atomic status + audit/history writes & missing audit on `createCollection` | `collections.controller.ts:220-374`, `brdSubscription.service.ts:1082-1105`, `monthlyFeeAccessControl.service.ts:307-325, 358-374`, `brdDailyLock.scheduler.ts:210-230` | `createCollection` writes no `FinancialAuditEvent`. Access status changes and audit/restriction history writes execute in separate queries — partial failures cause silent state/audit divergence. |
| **H-2d** | **HIGH** | Duplicate reversal request TOCTOU race | `collections.controller.ts:688-745` | Substring check `reason: { contains: collection.id }` runs outside a transaction, allowing concurrent reversal requests to exceed `collection.amountCollected`. |
| **H-2e** | **HIGH** | Cashbox reconciliation in-place overwrite without audit | `cashbox.controller.ts:227-250` | Re-submitting reconciliation for `(cashboxId, businessDate)` overwrites `DISCREPANCY_PENDING_INVESTIGATION` -> `BALANCED` in place with zero `FinancialAuditEvent`. |
| **H-2f** | **HIGH** | Multi-replica scheduler race on `brdDailyLock.scheduler.ts` | `brdDailyLock.scheduler.ts:6, 53-58` | Uses an in-process boolean `isJobRunning` without a PostgreSQL advisory lock (unlike `monthlyFeeRestriction.scheduler.ts:38-40`). |
| **H-2g** | **HIGH** | Missing `@unique` constraint on `Payment.providerOrderId` & non-sequential receipt numbers | `schema.prisma:447, 454`, `collections.controller.ts:15-19` | `Payment.providerOrderId` is only `@@index`, not `@unique`; `generateReceiptNumber()` uses `Math.random()` rather than a DB sequence. |
| **C-2** | **CRITICAL** | Three disjoint financial ledgers with no cross-ledger reconciliation | `schema.prisma:434-458, 933-1705, 1711-1908` | `SubscriptionPayment`, `Collection`/`Cashbox`/`StudentObligation`, and `Payment`/`CourseEnrollment` drift permanently out of sync. |
| **M-5** | **MEDIUM** | Timezone drift (Server UTC vs `Africa/Cairo`) | `brdSubscription.service.ts:1080, 1147-1149` vs `brdDailyLock.scheduler.ts:11-46` | Grace/lock boundary calculations disagree around Cairo midnight. |
| **L-1** | **LOW** | Floating-point (`Float`) monetary storage | `schema.prisma:274, 439, 1766, 1798-1802, 1827, 1852, 1871` | `Course.price`, `Payment.amount`, and all BRD subscription monetary fields use IEEE-754 `Float` instead of `Decimal(12, 2)`. |
| **L-3** | **INFO** | Unused `packages/shared/src/accounting/center/` library | `packages/shared/src/accounting/center/` | Formal accounting helpers exist in shared package but are bypassed by direct Prisma calls in `user-service`. |
