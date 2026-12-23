# Phase 2.6.1 — Financial Integrity & Idempotency Remediation (`H-2`)

- **Classification:** **`PARTIALLY CLOSED`** *(Application-layer atomic transactions, advisory locks, and idempotency implemented; real PostgreSQL concurrency contention tests are **`NOT TESTED`** due to Phase 2.6.1 no-DB-write boundary)*

## Implementation Details
1. **Atomic Idempotency Inside `$transaction` (`collections.controller.ts`):**
   - Moved `financialIdempotencyRecord.findUnique` and `financialIdempotencyRecord.create` **inside** `db.$transaction`, serialized with `pg_advisory_xact_lock(hashtext('collection:idemp:...'))`, closing the TOCTOU double-credit race.
2. **Atomic Audit Events (`collections.controller.ts`, `cashbox.controller.ts`, `brdSubscription.service.ts`):**
   - `createCollection`, `approveCollection`, `requestReversal`, `reconcileCashbox`, `recordSubscriptionPayment`, `approveSubscriptionPayment`, `requestBrdPaymentCancellation`, and `reviewBrdPaymentCancellation` all write `FinancialAuditEvent` records atomically inside the same `db.$transaction` using schema-verified columns (`eventType`, `targetEntity`, `targetEntityId`, `oldState`, `newState`, `metadata`).
3. **BRD Payment Idempotency (`brdSubscription.controller.ts`, `brdSubscription.service.ts`):**
   - `recordPayment` forwards `idempotencyKey` and `institutionId` into `recordSubscriptionPayment`, which acquires `pg_advisory_xact_lock` and checks/writes `financialIdempotencyRecord` inside `$transaction`.
4. **Multi-Replica Scheduler Safety (`brdDailyLock.scheduler.ts`):**
   - Added PostgreSQL session advisory lock `pg_try_advisory_lock(hashtext('ox_digital:brd_daily_lock_eval'))` with `pg_advisory_unlock` in `finally`.
   - Scoped automated daily locking strictly to `CENTER_STUDENT` (`POLICY 07`).
5. **Transactional Duplicate Reversal Prevention (`collections.controller.ts`):**
   - `requestReversal` acquires `pg_advisory_xact_lock` and validates `alreadyReversedOrPending + refundAmount <= amountCollected` inside `db.$transaction`.
