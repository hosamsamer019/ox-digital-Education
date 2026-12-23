# L-02 — Cross-Flow Activation Guard (`approveCollection`)

**Classification:** `VERIFIED CLOSED`  
**Primary Source File:** `services/user-service/src/controllers/accounting/collections.controller.ts` (`approveCollection`, lines 1207–1213)

## Root Cause (Phase 2.6.2)
Because BRD subscription payments mirror a `Collection` record tagged with `[BRD_PAYMENT:<id>]`, calling the generic `POST /api/accounting/collections/:id/approve` endpoint on that mirrored `Collection` could bypass the authoritative BRD subscription approval workflow (`approveSubscriptionPayment`) and trigger student access evaluation prematurely or double-credit the Cashbox.

## Implemented Remediation
- Added an explicit early guard in `approveCollection` before `$transaction`, Cashbox crediting, obligation allocation, or `evaluateStudentFinancialAccess`:
  - Checks if `typeof collection.notes === 'string' && collection.notes.includes('[BRD_PAYMENT:')`.
  - Immediately returns HTTP `409 Conflict` with error code `BRD_APPROVAL_REQUIRED`, instructing callers to use the canonical BRD subscription payment approval workflow.
- Confirmed via `services/user-service/src/routes/accounting.routes.ts` that no alternate collection-approval endpoint exists.
- Ordinary institutional collections (non-BRD) continue through `approveCollection` normally, crediting Cashbox atomically and recalculating student access only after all overdue obligations are checked.

## Verification
- Covered by Test 2 in `services/user-service/test/phase2_6_3a_ledger_and_concurrency.test.ts` (PASSED).
- Independently verified `VERIFIED CLOSED` by the Phase 2.6.3A Independent Adversarial Reviewer.
