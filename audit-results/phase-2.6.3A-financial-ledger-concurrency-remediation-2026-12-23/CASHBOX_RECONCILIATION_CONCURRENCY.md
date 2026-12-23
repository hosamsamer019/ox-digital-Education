# H-2.5 — Cashbox Reconciliation TOCTOU Concurrency Remediation

**Classification:** `VERIFIED CLOSED`  
**Modified File:** `services/user-service/src/controllers/accounting/cashbox.controller.ts` (`reconcileCashbox`, lines 198–302)

## Root Cause (Phase 2.6.2)
`reconcileCashbox` previously read `existingRec` and `cashbox`, checked the accountant immutability guard, aggregated shift transactions, and wrote the reconciliation outside a locked atomic transaction, creating a TOCTOU window where two concurrent reconciliation requests could overwrite each other or allow stale reads to clobber a newer reconciliation.

## Implemented Remediation
- Moved the entire read-validate-write-audit sequence inside a single `db.$transaction`:
  1. Acquires `SELECT pg_advisory_xact_lock(hashtext('cashbox:reconcile:' || cashbox.id || ':' || businessDate))`.
  2. Reads fresh `cashbox` and `existingRec` (`tx.cashboxReconciliation.findUnique`).
  3. Enforces the separation-of-duties immutability guard (`409 RECONCILIATION_IMMUTABLE_FOR_ACCOUNTANT`) if an `ACCOUNTANT` attempts to overwrite an existing discrepancy or finalized reconciliation.
  4. Aggregates shift transactions from the locked consistent snapshot.
  5. Atomically creates or updates the `CashboxReconciliation` and writes the `FinancialAuditEvent` in the same transaction.

## Verification
- Covered by Test 5 in `phase2_6_3a_ledger_and_concurrency.test.ts` and Test 4 in `phase2_6_1_financial_governance.test.ts` (both PASSED).
- Independently verified `VERIFIED CLOSED` by the Independent Adversarial Reviewer.
