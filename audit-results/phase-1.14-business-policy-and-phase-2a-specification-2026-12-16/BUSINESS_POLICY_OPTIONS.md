# Unresolved Business Policy Analysis & Options (Phase 1.14)

**Status:** Analysis & Recommendations ONLY. **Zero policies have been implemented or assumed approved.**

---

## 1. POL-01 to POL-04 — Refunds, Partial Refunds & Cancellations

### Business Problem
Currently, neither online `Payment` (`schema.prisma:420-444`) nor Institutional Accounting `Collection` has an approved end-to-end policy governing when a student is eligible for a full or partial refund, how consumed lessons are valued, and what happens to `CourseEnrollment` and academic records when a refund or cancellation is approved. Today, online `REFUNDED`/`VOIDED` webhooks are logged/ignored with HTTP `200`, leaving `Payment.status = COMPLETED` and course access active forever.

### Affected Roles & Workflows
- **Primary Manager:** Sole approver for refunds and cancellations.
- **Accountant:** Prepares refund/cancellation request and executes approved disbursement (never self-approves).
- **Student / Parent:** Access eligibility (`CourseEnrollment`, `StudentTeacher.accessStatus`), read-only financial statement.
- **Teacher:** Entitlement impact if a paid student is refunded.

### Implications
- **Financial/Accounting:** Original `Collection`/`Payment` and receipt number must stay immutable; refund must be recorded as a separate audited reversal/refund voucher (`FinancialAuditEvent`) reducing net recognized revenue and teacher entitlement.
- **Security/Integrity:** Without clear revocation rules, refunded users retain free access to paid videos/assessments; hard-deleting `CourseEnrollment` could break historical `AssessmentAttempt`/`Submission` reporting.

### Options
- **Full Refund Eligibility (`POL-01`):**
  - *Option A (Recommended):* Eligible only before course/service consumption (0 completed/attended lessons and 0 submitted assessments) within an owner-defined window (e.g., 7 days), requiring Primary Manager approval.
  - *Option B:* Manager discretionary full refund at any time with mandatory written reason and audit log.
  - *Option C:* No refunds (credit balance only on `StudentFinancialAccount`).
- **Partial Refund Calculation (`POL-02`):**
  - *Option A (Recommended):* **Lesson-based pro-rata** (refund = paid amount minus delivered/attended or scheduled-and-passed lessons, capped by Primary Manager approval). Reflects actual academic delivery fairly.
  - *Option B:* **Calendar-based pro-rata** (remaining days / total billing cycle days). Simpler, but unfair when lessons are unevenly spaced.
  - *Option C:* No partial refunds (full refund before start, or zero refund after start).
- **Access & Academic History on Refund/Cancellation (`POL-03` & `POL-04`):**
  - *Option A (Recommended):* **Immediate soft-revocation** (`CourseEnrollment.status = REVOKED`, `revokedAt`, `revocationReason`) immediately blocking `checkUserEnrollment` while preserving `AssessmentAttempt`, `Submission`, `VideoProgress`, and original `Payment`/`Collection` intact. Historical records prior to cutover remain untouched unless manually reviewed by Primary Manager.
  - *Option B:* Keep access until end of current billing period (risk: abuse on instant online refunds).
  - *Option C:* Flag consumed courses (>X% progress) for manual Primary Manager access decision rather than auto-revocation.

---

## 2. POL-05 — Expense Approval Limits

### Business Problem
Currently, `expenses.controller.ts:137-311` routes **every** `ExpenseVoucher` to `PENDING_APPROVAL` and requires Primary Manager approval regardless of amount. There is no configurable petty-cash threshold.

### Affected Roles & Workflows
- **Accountant:** Prepares, submits, and (after approval) disburses expense vouchers.
- **Primary Manager:** Configures thresholds, approves/rejects vouchers above threshold, audits all disbursements.

### Options
- *Option A:* **Zero self-approval / 100% Primary Manager approval (Current Code Behavior).** Maximum control, zero threshold complexity; slightly higher manager workload for tiny petty-cash items.
- *Option B (Recommended):* **Per-branch configurable petty-cash threshold by expense category** (e.g., `UTILITIES`/`SUPPLIES` up to owner-set cap can be fast-tracked, while `SALARIES`, `REFUNDS`, `EQUIPMENT`, and anything above cap ALWAYS require Primary Manager approval; anti-self-approval remains enforced—the preparer can never approve).
- *Option C:* Institution-wide flat threshold across all categories. Simpler, but less flexible between large and small branches.

---

## 3. POL-06 — Cashbox Discrepancies (Shortages & Surpluses)

### Business Problem
`CashboxReconciliation` (`schema.prisma:986-1013`) already computes `difference = actualCountedClosingBalance - expectedClosingBalance` and sets `ReconciliationStatus` (`BALANCED`, `DISCREPANCY_PENDING_INVESTIGATION`, `DISCREPANCY_RESOLVED`). However, no approved rule defines how shortages/surpluses are resolved, whether opening balances carry forward the counted or expected amount, or when repeated discrepancies escalate.

### Affected Roles & Workflows
- **Accountant / Cashier:** Performs daily physical count and submits closing record (original closing record is immutable).
- **Primary Manager:** Investigates discrepancies, approves separate adjustment entry, monitors repeat-discrepancy reports.

### Options
- *Option A (Recommended):* **Preserve original closing immutable + Primary Manager adjustment entry.** Cashbox remains in `DISCREPANCY_PENDING_INVESTIGATION` until Primary Manager records a separate audited `CashboxAdjustment` (classified explicitly as `CASH_SHORTAGE_RECEIVABLE` or `UNEXPLAINED_SURPLUS_LIABILITY`, NEVER silently booked as expense/income). Next day's opening balance equals `actualCountedClosingBalance` (physical cash on hand) with the discrepancy tracked separately until resolved. Auto-flag any cashbox with ≥2 discrepancies in 30 days.
- *Option B:* Strict freeze—block next-day cashbox collections until Primary Manager resolves prior-day discrepancy. Strongest control, but risks halting branch operations at morning opening.
- *Option C:* Small tolerance auto-resolve (e.g., ±5 EGP) + Manager approval above tolerance. *(Risk: weakens strict accountability; not recommended without explicit owner approval.)*

---

## 4. POL-07 — Teacher Compensation, Shared Bank Deposits & Late Student Payments

### POL-07A — Teacher Starting or Leaving Mid-Month
- **Problem:** Approved rule links teacher entitlements to students who actually paid, under management payroll control, but does not define mid-month start/departure proration.
- **Options:**
  - *Option A (Recommended):* **Session-based / Paid-student attribution for approved active period** — teacher earns entitlement strictly for paid students' sessions delivered during their approved active dates (verified by attendance/course schedule), finalized in a management-approved payroll batch.
  - *Option B:* Calendar-day proration (`activeDays / daysInMonth`) applied to paid students' monthly fees.
  - *Option C:* Manual Primary Manager payroll adjustment per mid-month hire/exit with mandatory audit note.

### POL-07B — Shared Bank Deposits Across Branches
- **Problem:** `BankTransaction` (`schema.prisma:1513-1534`) has a single `matchedCollectionId` (`String?`). When a single bank transfer/deposit covers multiple students or branches, a 1:1 link cannot split the deposit without risking duplicate revenue recognition or leaving portions unmatched.
- **Options:**
  - *Option A (Recommended):* **1-to-Many Allocation Table (`BankTransactionAllocation`) with strict sum invariant** (`SUM(allocatedAmount) <= BankTransaction.amount`). Every deposit enters as `UNMATCHED`; Accountant proposes allocations with mandatory transfer reference/slip evidence; Primary Manager approves cross-branch allocations; system blocks over-allocation or duplicate matching. Unidentified deposits stay `UNMATCHED` (suspense) and are NEVER recognized as revenue until matched.
  - *Option B:* Require separate bank accounts per branch (eliminates shared deposits operationally, but may not match real banking setup).

### POL-07C — Late Student Payments (Grace Period, Access & Reinstatement)
- **Problem:** Teacher-scoped financial access (`ACTIVE`, `GRACE_PERIOD`, `LOCKED`, `RESTRICTED`) is already implemented (`enrollment.ts:19-50`), but exact grace duration, partial/disputed payment treatment, and automatic reinstatement rules are not yet owner-approved.
- **Options:**
  - *Option A (Recommended):* **Configurable per-teacher / per-institution grace days** (owner sets exact N days, e.g., 5–7 days; zero assumed default); upon expiry, only that teacher's `StudentTeacher.accessStatus` transitions to `LOCKED` (other teachers unaffected), debt remains recorded on `StudentObligation`, and full payment immediately restores `ACTIVE`. Disputed/partial cases require Primary Manager time-bound exception (`exceptionActiveUntil` + audit reason).
  - *Option B:* Fixed institution-wide grace period with manual Manager lock/unlock only (no automated locking).

---

## 5. POL-08 — Online Payments & Institutional Accounting Boundary

### Preserved Non-Negotiable Rules
- Institutional accounting collections remain **manually recorded only** (`CASH`, `POS`, `BANK_TRANSFER`, `MIXED`).
- Stripe, Paymob, and Fawry remain **separate online course-payment integrations**; historical `Payment` records are preserved.

### Specification of Boundary & Unresolved Details
- **Authoritative Records:**
  - Online channel: `Payment` (authoritative for gateway settlement & `CourseEnrollment` entitlement) + proposed `WebhookEvent` (authoritative for provider event audit).
  - Institutional channel: `Collection` + `CashboxTransaction` + `StudentObligation` (authoritative for branch cashboxes & center tuition).
- **Zero Double-Counting Rule:** Online `Payment` rows MUST NEVER generate `CashboxTransaction` or branch `Collection` rows.
- **Separate Reconciliation Reporting:** Executive/Admin financial reports should display **two clearly separated sections** — (1) Institutional Branch Collections (`Collection`) and (2) Online Course Settlements (`Payment`, showing gross amount, provider fees if recorded, refunds/disputes, and net settlement) — plus a combined executive summary clearly labeled by channel.
- **Owner Decision Needed (`POL-08`):** Confirm whether online course gateways should (a) remain **disabled/mock-only** in production while keeping historical `Payment` reporting read-only, OR (b) be prepared for separate future activation **after** Phase 2A schema + vendor certification, with separate online-channel settlement reporting.
