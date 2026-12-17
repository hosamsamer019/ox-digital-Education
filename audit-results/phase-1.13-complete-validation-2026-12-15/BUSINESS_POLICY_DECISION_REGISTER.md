# Business Policy Decision Register (Phase 1.13)

## 1. Already Approved & Preserved Policies
- **Primary Manager Authority:** Exclusive approval authority for pricing, discounts, exemptions, refunds, and cancellations.
- **Accountant Separation of Duties:** Records collections, prepares expenses, and approves Manager reversal requests — never approves own requests, never modifies official pricing.
- **Immutability & Auditability:** Original financial records and receipts are never silently deleted; reversals are separate audited events.
- **Legacy Preservation:** Legacy `Payment` table and Stripe/Paymob/Fawry code remain preserved; online payment gateways are NOT automatically activated inside the Institutional Accounting Core.
- **Role Structure:** No `ASSISTANT` role introduced.

## 2. Unresolved Policies Requiring Explicit Owner Approval (NOT Implemented)
| ID | Policy Area | Decision Required |
|---|---|---|
| `POL-01` | Full Refund Enrollment Revocation | Immediately revoke/soft-lock `CourseEnrollment` or keep access pending Manager review? |
| `POL-02` | Partial Refunds | Supported (`PARTIALLY_REFUNDED`) or rejected/manual-only? |
| `POL-03` | Voided Authorizations | Close `PENDING`/`AUTHORIZED -> VOIDED` with no enrollment change? |
| `POL-04` | Consumed Course Refunds | Auto-revoke regardless of watch/exam progress, or flag for Manager review? |
| `POL-05` | Expense Approval Thresholds | Exact monetary thresholds requiring Primary Manager sign-off vs Accountant execution? |
| `POL-06` | Cashbox Discrepancy Policy | Tolerance threshold, mandatory incident note, and reconciliation approval workflow? |
| `POL-07` | Teacher Proration, Shared-Bank Attribution & Overdue Access | Mid-month fee proration formula, shared bank account attribution rules, and overdue grace/lock escalation thresholds? |
| `POL-08` | Online Payment Accounting Unification | Post online gateway completions/refunds into Institutional Accounting Core or keep online gateways disabled? |
