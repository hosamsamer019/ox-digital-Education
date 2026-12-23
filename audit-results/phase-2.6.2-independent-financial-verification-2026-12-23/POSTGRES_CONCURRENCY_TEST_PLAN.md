# Phase 2.6.2 — Real PostgreSQL Concurrency Test Plan (Gated for Separate Approval)

Execute ONLY after owner approves: (a) source-level fixes for the 6 H-2 flaws, (b) `S-02`/`S-03` schema migrations, and (c) write-enabled testing against the isolated disposable Postgres container (`127.0.0.1:5435`, `ox_digital_disposable_verify`, `ox_verify`, `ox-digital-verify-postgres`).

---

## Pre-Flight Identity Gate (Mandatory)
Verify via `SELECT current_database(), current_user, inet_server_port();` that database === `ox_digital_disposable_verify`, user === `ox_verify`, port === `5435`. Abort immediately on any mismatch. Never touch port `5436`.

## Concurrency Test Scenarios (`Promise.all` Parallel Workers)

| # | Scenario | Concurrency Pattern | Pass Assertion |
|---|---|---|---|
| **CT-1** | Concurrent `createCollection` with identical `idempotencyKey` | 10 parallel POSTs with same key | Exactly **1** `Collection` row, **1** `CashboxTransaction`, cashbox incremented **once**, 9 cached responses, `0` `500` errors. |
| **CT-2** | Concurrent `recordSubscriptionPayment` with identical `idempotencyKey` | 10 parallel POSTs with same key | Exactly **1** `SubscriptionPayment`, **1** `BranchSequentialReceipt`, `branchReceiptCounter.lastSequence` incremented by **exactly 1** (zero sequence gaps). |
| **CT-3** | Concurrent `approveCollection` / `approveSubscriptionPayment` | 5 parallel manager approvals for same payment | Exactly **1** `200 OK`, **4** `409 Conflict`, **1** `COLLECTION_APPROVED` / `BRD_PAYMENT_APPROVED` audit event, obligations allocated **once**. |
| **CT-4** | Concurrent partial `reviewReversal` on same `Collection` | 2 pending adjustments (`60%` + `60%` of `amountCollected`) approved simultaneously | Exactly **1** succeeds, **1** fails with over-reversal guard; total reversed `<= amountCollected`, cashbox balance `>= 0`. |
| **CT-5** | Concurrent `payment_intent.succeeded` + `charge.refunded` / duplicate Paymob webhooks | 5 parallel paid + 5 parallel refund webhooks for same `providerOrderId` | Exactly **1** `Payment` row (enforced by `S-03` composite unique), final status `REFUNDED`, `CourseEnrollment` count = `0`, zero duplicate rows. |
| **CT-6** | Multi-replica `runBrdDailyLockEvaluation` & `runMonthlyFeeRestriction` | 3 parallel invocations against live Prisma pool | Exactly **1** executes, **2** skip cleanly, **0** leaked `pg_locks` (`SELECT COUNT(*) FROM pg_locks WHERE locktype = 'advisory'` returns `0` post-run). |
| **CT-7** | Concurrent `reconcileCashbox` for same `(cashboxId, businessDate)` | 5 parallel accountant reconciliations | Exactly **1** succeeds (`200`), **4** return `409 RECONCILIATION_IMMUTABLE_FOR_ACCOUNTANT`, zero `P2002` `500` errors. |
