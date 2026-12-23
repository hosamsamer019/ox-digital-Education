# L-01 — BRD Cancellation & Mirrored Collection Ledger Consistency

**Classification:** `VERIFIED CLOSED`  
**Primary Source File:** `services/user-service/src/services/brdSubscription.service.ts` (`reviewBrdPaymentCancellation`, lines 1416–1640)

## Root Cause (Phase 2.6.2)
`reviewBrdPaymentCancellation` reverted `SubscriptionPayment` and `StudentMonthlySubscription` upon Primary Manager approval, but never updated the mirrored institutional `Collection` tagged with `[BRD_PAYMENT:<id>]` or its active `CollectionAllocation`s, leaving canceled BRD payments counted as active institutional revenue.

## Implemented Remediation
1. **Atomic Transaction & Lock:** Acquires `pg_advisory_xact_lock(hashtext('brd:cancel:' + paymentId))` inside `db.$transaction` and rejects duplicate cancellations (`409 ALREADY_CANCELLED`).
2. **Separation of Duties:** Requires an Accountant `REFUND_REQUEST` audit record and enforces anti-self-approval (`PRIMARY_MANAGER` cannot approve their own request; Accountant cannot approve/reject).
3. **Mirrored Collection Reversal:** Locates the mirrored `Collection` via `notes: { contains: '[BRD_PAYMENT:' + paymentId + ']' }`, marks it `status: 'REVERSED'` with `reversedAt`, `reversedByUserId`, and `reversalReason`, and marks active `CollectionAllocation` rows `status: 'REVERSED'`.
4. **Original Record Preservation:** Preserves original `SubscriptionPayment`, `BranchSequentialReceipt`, and `Collection` rows intact (no deletion or silent overwrite).
5. **Conditional Cashbox Debit:** Debits `Cashbox` ONLY when `payment.status === 'CONFIRMED'` and `payment.receivingMethod === 'CASH'`, using an atomic non-negative floor check (`currentBalance: { gte: payment.totalAmount }`). Pending cancellations and rejected cancellations never alter Cashbox balances.
6. **Access Recalculation:** Re-evaluates student financial access after reverting subscription balances.

## Verification
- Covered by Test 1 in `services/user-service/test/phase2_6_3a_ledger_and_concurrency.test.ts` (PASSED).
- Independently verified `VERIFIED CLOSED` by the Phase 2.6.3A Independent Adversarial Reviewer.
