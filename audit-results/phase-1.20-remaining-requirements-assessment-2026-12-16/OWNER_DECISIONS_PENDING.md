# Phase 1.20 — Pending Owner Decisions (`DEC-01`..`DEC-07`)

No business policy value may be invented by engineering. The following **7 explicit owner decisions** remain unresolved across `OWNER_POLICY_REGISTER.md`, `PHASE_2A_TECHNICAL_SPEC_FINAL.md`, and `OWNER_APPROVAL_REQUIRED_ACTIONS.md`:

| ID | Policy Ref | Unresolved Owner Question | Blocks |
|---|---|---|---|
| **DEC-01** | `POL-01` | What is the exact refund/cancellation formula when a **student** cancels **before any lesson is used** (since it is explicitly NOT an automatic full refund)? | Automated pre-start student refund calculation |
| **DEC-02** | `POL-02` | How should discounts, student absences, and exceptional cases be treated in **partial unused-lesson refunds**? | Refund engine edge cases |
| **DEC-03** | `POL-05` | What are the **exact expense categories**, **exact monetary approval thresholds**, and **within-limit approval rules**? | Expense approval enforcement & `ApprovalsPage` rules |
| **DEC-04** | `POL-06` | What is the exact **accounting settlement classification** for investigated cashbox shortages/surpluses (e.g., receivable vs liability, next-day carry-forward, repeat-discrepancy escalation threshold)? | Cashbox variance settlement workflow |
| **DEC-05** | `POL-07A` | How should **cancelled, postponed, or absence-related lessons** affect teacher mid-month compensation? | Teacher compensation calculation |
| **DEC-06** | `POL-07C` | What is the **exact default number of late-payment grace days** (and any partial/disputed payment exception)? | Grace-period scheduler configuration |
| **DEC-07** | `PHASE_2A_TECHNICAL_SPEC_FINAL.md` + `ACT-01..05` | (a) Approval of `ROUND(x::numeric, 2)` rounding rule for `Float` → `Decimal(12,2)`; (b) disposition of any existing live-DB duplicate `(provider, providerOrderId)` or orphaned `Payment.courseId` rows after read-only SQL inspection; (c) operational approvals (`ACT-01..05`: persistent avatar volume in `docker-compose.production.yml`, rebuilds, Git push). | Phase 2A database migration & future production readiness |
