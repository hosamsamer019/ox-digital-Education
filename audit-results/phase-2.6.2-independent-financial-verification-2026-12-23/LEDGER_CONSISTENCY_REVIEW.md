# Phase 2.6.2 — Financial Ledger Consistency Review

- **Axis Verdict:** **`FAIL (OPEN DEFECTS)`**

## 1. Verified Ledger Strengths
- Legacy online `Payment` records (`schema.prisma:434-458`) remain strictly isolated from Institutional Accounting and BRD subscriptions.
- Original receipts (`BranchSequentialReceipt`, `Collection.receiptNumber`) and historical payment records are preserved on cancellation/reversal (never deleted).
- `approveCollection` checks `collection.unallocatedAmount > 0` before allocating FIFO, so calling it on a mirrored BRD `Collection` (`unallocatedAmount: 0`) does **not** double-allocate `StudentObligation` rows.

## 2. Open Ledger Consistency Defects (Must Fix Before Acceptance)
1. **BRD Cancellation Never Marks Mirrored `Collection` as `REVERSED` (`brdSubscription.service.ts:1466-1567`):**
   - `recordSubscriptionPayment` creates a mirrored `Collection` (`status: 'COLLECTED'`, `notes: '[BRD_PAYMENT:<id>]...'`).
   - When `reviewBrdPaymentCancellation` approves cancellation, it marks `SubscriptionPayment.status = 'CANCELLED'` and posts a `COLLECTION_REVERSED` `CashboxTransaction`, **but never updates the mirrored `Collection` to `status: 'REVERSED'`**.
   - **Impact:** Accounting reports (`reports.controller.ts:29, 60-76, 291-312`) permanently overstate revenue by every cancelled BRD payment.
2. **Missing Non-Negative Cashbox Balance Check on BRD Cancellation (`brdSubscription.service.ts:1497-1500`):**
   - Unlike Institutional `reviewReversal` (`collections.controller.ts:1082`, which guards `currentBalance: { gte: cashToDeduct }`), `reviewBrdPaymentCancellation` blindly decrements `cashbox.currentBalance`, permitting negative cashbox balances.
3. **Cross-Flow `approveCollection` Activation Bypass on Mirrored BRD `Collection` (`collections.controller.ts:1153-1330`):**
   - `approveCollection` does not reject collections tagged `[BRD_PAYMENT:...]`. Calling it invokes `evaluateStudentFinancialAccess(..., 'MANAGER_COLLECTION_APPROVAL')`, which checks only `StudentObligation` (not `StudentMonthlySubscription`) and can flip `User.financialAccessStatus` from `LOCKED` to `ACTIVE` while `SubscriptionPayment` is still `PENDING_APPROVAL`.
4. **Premature `COLLECTED` Status & Cashbox Credit Before Manager Approval (`S-02`):**
   - Both `createCollection` (`collections.controller.ts:245-285`) and `recordSubscriptionPayment` (`brdSubscription.service.ts:962-1014`) persist `Collection.status = 'COLLECTED'` and increment `Cashbox.currentBalance` immediately upon Accountant entry, causing unapproved collections to appear in official revenue reports and printed receipts (`receipts.controller.ts:380-381` prints `'معتمد ومحصل'`). Requires `S-02` (`CollectionStatus.PENDING_APPROVAL`).
