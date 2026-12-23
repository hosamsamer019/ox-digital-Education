# Phase 2.6.3A — Cross-Flow Financial Invariants Matrix

| # | Financial Invariant | Enforcement Mechanism | Status |
|---|---|---|---|
| 1 | Every confirmed Collection has a consistent accounting effect | `createCollection` (Manager) & `approveCollection` credit Cashbox atomically inside `$transaction`; Accountant entry defers credit until approval. | **VERIFIED CLOSED** |
| 2 | Every approved reversal affects the original operation exactly once | `pg_advisory_xact_lock` on parent Collection + atomic `updateMany({ status: 'PENDING_APPROVAL' })` + `ALREADY_CANCELLED` guard in BRD. | **VERIFIED CLOSED** |
| 3 | A pending payment does not count as confirmed revenue | Deferred Cashbox credit + `resolvePendingApprovalCollectionIds` exclusion in `getFinancialSummary` & `getIncomeBreakdown` + pending PDF/HTML/JSON receipt states. | **PARTIALLY CLOSED** *(S-02 schema enum pending)* |
| 4 | A canceled BRD payment cannot remain confirmed institutional revenue | `reviewBrdPaymentCancellation` marks mirrored `[BRD_PAYMENT:<id>]` `Collection` and allocations `REVERSED`. | **VERIFIED CLOSED** |
| 5 | A canceled payment cannot leave a stale paid obligation | Subscription reverted to `UNPAID` / `amountPaid` decremented + student access re-evaluated. | **VERIFIED CLOSED** |
| 6 | A duplicate request cannot create a duplicate Cashbox credit | Locked `financialIdempotencyRecord` + SHA-256 `requestHash` checked before receipt counter & Cashbox credit. | **VERIFIED CLOSED** |
| 7 | A partial payment cannot clear an overdue obligation / unlock access | Policy 06 preserved; full settlement required before unrestricted activation. | **VERIFIED CLOSED** |
| 8 | Generic `approveCollection` cannot bypass BRD approval | `409 BRD_APPROVAL_REQUIRED` guard on `[BRD_PAYMENT:` collections. | **VERIFIED CLOSED** |
| 9 | An accountant cannot approve their own financial operation | Anti-self-approval + canonical `isAuthorizedPrimaryManager` checks preserved across collections, BRD payments, reversals, cancellations, and cashbox reconciliations. | **VERIFIED CLOSED** |
| 10 | A negative Cashbox balance cannot be produced by a reversal | Atomic `cashbox.updateMany({ where: { ..., currentBalance: { gte: amount } } })` -> `409 INSUFFICIENT_CASHBOX_BALANCE` in both BRD cancellation and `reviewReversal`. | **VERIFIED CLOSED** |
| 11 | All financial state transitions retain an atomic audit trail | `FinancialAuditEvent` written inside the same `$transaction` across collections, approvals, reversals, cancellations, and reconciliations. | **VERIFIED CLOSED** |
| 12 | Failed operations cannot leave partial financial effects | All multi-step mutations execute inside `db.$transaction`; floor/conflict/lock failures roll back atomically. | **VERIFIED CLOSED** |
