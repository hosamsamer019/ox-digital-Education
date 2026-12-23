# H-2.1 — Idempotency Verification Before Receipt Counter Allocation

**Classification:** `VERIFIED CLOSED`  
**Modified Files:**
- `services/user-service/src/controllers/accounting/collections.controller.ts` (`createCollection`, lines 220–259)
- `services/user-service/src/services/brdSubscription.service.ts` (`recordSubscriptionPayment`, lines 791–822)

## Root Cause (Phase 2.6.2)
1. Receipt sequence counter (`branchReceiptCounter.upsert`) could be incremented before idempotency checks completed, burning receipt numbers on retries.
2. `createCollection` had an unguarded pre-transaction idempotency fast-path that returned cached `201` responses even if the caller reused the same `idempotencyKey` with a materially different payload.
3. In `recordSubscriptionPayment`, running the idempotency lookup after the month-validation loop caused post-approval retries to throw `Month X/Y is already paid` instead of replaying the cached response.

## Implemented Remediation
1. **Removed Unguarded Early Fast-Path:** All idempotency checks in `createCollection` now run atomically inside `db.$transaction` under `pg_advisory_xact_lock(hashtext('collection:idemp:' + institutionId + ':' + idempotencyKey))`.
2. **SHA-256 Payload Hash Conflict Detection:** Computes a deterministic SHA-256 `requestHash` over `{ studentId, amount, currency, tenders, cashboxId }` (or `{ studentId, teacherId, months, amount, receivingMethod }` in BRD). Reusing an `idempotencyKey` with a different `requestHash` returns HTTP `409 IDEMPOTENCY_KEY_PAYLOAD_MISMATCH` with zero receipt counter allocation and zero Cashbox/ledger mutation.
3. **Step-0 Placement in BRD:** `recordSubscriptionPayment` executes the locked idempotency check at step 0 inside `db.$transaction` — before both the `for (const m of months)` loop and `branchReceiptCounter.upsert`.

## Verification
- Covered by Test 4 (409 payload mismatch + zero counter increment) and Test 6 (deterministic deferred-promise concurrency barrier proving 2 simultaneous identical requests allocate exactly 1 receipt sequence and 1 collection) in `phase2_6_3a_ledger_and_concurrency.test.ts`.
- Independently verified `VERIFIED CLOSED` by the Independent Adversarial Reviewer.
