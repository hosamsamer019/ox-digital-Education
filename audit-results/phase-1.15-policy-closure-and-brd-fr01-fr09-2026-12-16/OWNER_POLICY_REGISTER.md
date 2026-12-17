# Owner Policy Register — Consolidated Approved Decisions (Phase 1.14 Closure)

**Date:** 2026-12-16  
**Project:** OX-DIGITAL Education *(formerly named AL-SADEN in historical BRD documents — same project)*  
**Permanent Release Scope:** **1 Branch, 1 Teacher only** (no multi-branch, no inter-branch transfers/allocations, no multi-teacher creation, no Assistant accounts/role).

---

## 1. Approved Owner Policy Decisions

| ID | Policy Area | Approved Owner Decision | Explicit Unresolved Values / Exclusions (DO NOT INVENT) | Status |
|---|---|---|---|---|
| **POL-01** | Full refund before any lesson is used | Institution cancellation before any lesson used → full refund. Student cancellation before any lesson used → NOT automatic (separate student-cancellation policy applies). Mandatory Primary Manager approval; original payment/receipt preserved; refund recorded as separate audited operation. | Detailed student-cancellation formula before course start remains unspecified. | **APPROVED (WITH EXCLUSION)** |
| **POL-02** | Partial refund calculation basis | Calculated strictly on value of **unused lessons** (NOT calendar-time proration). | Do not infer discount, absence, or exceptional-case rules. | **APPROVED** |
| **POL-03** | Student cancellation after course begins | Refund full value of unused lessons; **zero administrative fee**; count used lessons via approved attendance/delivery records; Primary Manager alone approves; original receipt preserved; separate audited refund. | None. | **APPROVED** |
| **POL-04** | Institution cancellation after course begins | Refund full value of all unused lessons; do NOT refund delivered lessons; no unapproved deductions; Primary Manager alone approves; original receipt preserved; separate audited refund. | None. | **APPROVED** |
| **POL-05** | Expense approval limits | Limits vary by expense category and branch; expenses exceeding configured limit require Primary Manager approval; preparer can NEVER approve own expense; full audit trail. | **Actual monetary thresholds, exact expense categories, and within-limit approval rules remain UNSPECIFIED — do not invent defaults.** | **APPROVED (VALUES PENDING)** |
| **POL-06** | Cashbox discrepancies | Zero direct discrepancy adjustment allowed; every shortage or surplus requires documented investigation and mandatory review before any adjustment; preserve reason, investigation outcome, and full audit trail. | Do not invent roles beyond existing approved role model. | **APPROVED** |
| **POL-07A** | Teacher mid-month compensation | Based strictly on lessons actually delivered or contractually earned (NOT calendar-day proration). | Cancelled, postponed, or absence-related lesson policies remain unspecified. | **APPROVED (WITH EXCLUSION)** |
| **POL-07B** | Multi-branch bank deposit allocation | **NOT APPLICABLE** — current release operates with **1 branch only**. Do not implement multi-branch allocation or inter-branch transfers. | Excluded by permanent single-branch scope. | **NOT APPLICABLE** |
| **POL-07C** | Late student payment grace period | Configurable grace period after due date controlled by Primary Manager; expiry without payment suspends student attendance until settled. | **Exact default number of grace days remains UNSPECIFIED — do not invent a default.** | **APPROVED (VALUE PENDING)** |
| **CLAR-01** | Collection reversal control | Accountant submits reversal request with reason; **Primary Manager alone approves and executes reversal**; Accountant cannot reverse own collection directly; original collection/receipt preserved; separate audited event. | Existing `collections.controller.ts` reversal role direction must be aligned in a future authorized accounting phase. | **APPROVED** |
| **CLAR-02** | Cashbox ownership | **Exactly one cashbox** associated with the single current branch. **Do NOT introduce `ownerTeacherId`** or multiple cashboxes. | Permanently closes prior `ownerTeacherId` proposal. | **APPROVED** |
| **POL-08** | Institutional accounting vs online payment boundary | Institutional collections remain manual only (`CASH`, `POS`, `BANK_TRANSFER`, `MIXED`). Do NOT activate Stripe, Paymob, or Fawry inside institutional accounting. Preserve legacy `Payment` records and integrations separately. | Online payment activation remains **NOT AUTHORIZED**. | **APPROVED** |
