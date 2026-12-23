# H-2.3 — Reversal Parent-Collection Locking

**Classification:** `VERIFIED CLOSED`  
**Modified File:** `services/user-service/src/controllers/accounting/collections.controller.ts` (`reviewReversal`, lines 999–1033)

## Root Cause (Phase 2.6.2)
`reviewReversal` summed prior approved reversals for a parent `Collection` without holding a transaction-scoped lock on the parent `Collection`. Two concurrent approval calls targeting separate pending reversal adjustments against the same `Collection` could both read `priorApproved = 0`, pass the over-reversal check, and over-refund the original collection.

## Implemented Remediation
- Inside `db.$transaction`, before summing `priorApproved` adjustments or mutating balances, `reviewReversal` acquires a transaction-scoped PostgreSQL advisory lock keyed on the parent Collection:
  `SELECT pg_advisory_xact_lock(hashtext('collection:reversal:' || collection.id))`
- Atomically claims the pending adjustment via `tx.financialAdjustment.updateMany({ where: { id: adjustment.id, status: 'PENDING_APPROVAL' }, data: { status: 'APPROVED', ... } })` so duplicate approval of the same adjustment is also impossible.
- All balance updates, obligation rollbacks, and Cashbox floor-checked debits execute inside the same transaction so any failure rolls back completely.

## Verification
- Covered by Test 5 in `services/user-service/test/phase2_6_3a_ledger_and_concurrency.test.ts` (verifies `$executeRaw` advisory lock acquisition and over-reversal rejection when `priorApproved + amount > collection.amountCollected`).
- Independently verified `VERIFIED CLOSED` by the Independent Adversarial Reviewer.
- *Note:* Real multi-connection PostgreSQL contention remains untested (prohibited in Phase 2.6.3A).
