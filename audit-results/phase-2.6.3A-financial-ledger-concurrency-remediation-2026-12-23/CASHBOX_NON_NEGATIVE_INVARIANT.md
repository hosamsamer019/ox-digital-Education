# L-04 — Cashbox Non-Negative Balance Invariant

**Classification:** `VERIFIED CLOSED`  
**Modified Files:**
- `services/user-service/src/services/brdSubscription.service.ts` (`reviewBrdPaymentCancellation`, lines 1551–1565)
- `services/user-service/src/controllers/accounting/collections.controller.ts` (`reviewReversal`, lines 1098–1155, 1191–1197)

## Implemented Remediation
1. **Atomic Floor Guard in BRD Cancellation (`reviewBrdPaymentCancellation`):**
   - Replaced unchecked `cashbox.update({ data: { currentBalance: { decrement } } })` with conditional `tx.cashbox.updateMany({ where: { id, institutionId, branchId, status: 'ACTIVE', deletedAt: null, currentBalance: { gte: payment.totalAmount } }, data: { currentBalance: { decrement: payment.totalAmount } } })`.
   - If `count !== 1`, throws `409 INSUFFICIENT_CASHBOX_BALANCE`, rolling back the entire transaction so no negative balance or partial reversal state can commit.
2. **Atomic Floor Guard + Deferred-Credit Check in Institutional Reversal (`reviewReversal`):**
   - Checks `FinancialAuditEvent` (`COLLECTION_RECORDED_PENDING_APPROVAL` vs `COLLECTION_APPROVED`) to ensure reversing an unapproved Accountant collection whose Cashbox credit was deferred does NOT erroneously debit Cashbox.
   - Enforces the same atomic `tx.cashbox.updateMany` with `currentBalance: { gte: cashToDeduct }` and returns HTTP `409 INSUFFICIENT_CASHBOX_BALANCE` on floor breach.

## Verification
- Tested in `services/user-service/test/phase2_6_3a_ledger_and_concurrency.test.ts` (Test 1 verifies `409 INSUFFICIENT_CASHBOX_BALANCE` rejection when Cashbox balance is insufficient).
- Independently verified `VERIFIED CLOSED` across both reversal paths by the Independent Adversarial Reviewer.
- *Note:* Real PostgreSQL concurrent debit verification remains deferred until owner-approved disposable DB testing.
