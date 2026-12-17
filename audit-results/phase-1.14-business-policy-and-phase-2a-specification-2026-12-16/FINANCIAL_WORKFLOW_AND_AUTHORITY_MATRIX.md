# Financial Workflow, Authority & Cross-System Consistency Matrix (Phase 1.14)

## 1. Role Authority & Preparer/Approver Separation

| Financial Action | Primary Manager (`ADMIN` + `isPrimaryManager: true`) | System Admin (`ADMIN` non-PM) | Accountant (`ACCOUNTANT`) | Teacher (`TEACHER`) | Student (`ONLINE`/`CENTER`) | Parent (`PARENT`) |
|---|---|---|---|---|---|---|
| Manage fee catalog, pricing, discounts, exemptions | **APPROVE / EXECUTE (Exclusive)** | Denied (`403`) | Denied (`403`) | Denied (`403`) | Denied | Denied |
| Record institutional manual collection (`CASH/POS/BANK/MIXED`) | View / Supervise | Denied | **EXECUTE (Branch-scoped)** | **EXECUTE (Own students only)** | Denied | Denied |
| Prepare & submit expense voucher | View / Supervise | Denied | **PREPARE / SUBMIT** | Denied | Denied | Denied |
| Approve / reject expense voucher | **APPROVE / REJECT (Anti-self-approval)** | Denied | **DENIED (Never self-approves)** | Denied | Denied | Denied |
| Disburse approved expense from branch cashbox | Supervise | Denied | **EXECUTE (Approved only)** | Denied | Denied | Denied |
| Daily cashbox closing (`CashboxReconciliation`) | Review / Resolve discrepancy | Denied | **SUBMIT COUNT** | Denied | Denied | Denied |
| Approve cashbox discrepancy adjustment (`POL-06`) | **APPROVE (Pending POL-06)** | Denied | **PREPARE / REPORT ONLY** | Denied | Denied | Denied |
| Approve refund / cancellation (`POL-01..04`) | **APPROVE (Exclusive)** | Denied | **PREPARE / DISBURSE** | Denied | Request only | Request only |
| Collection reversal (`CLAR-01` — see note below) | *Dual-control participant* | Denied | *Dual-control participant* | Denied (`403`) | Denied | Denied |
| View financial statements | Full institution | Denied | Branch-scoped | Own students only | Own account (Read-only) | Linked children (Read-only) |
| Delete original receipt / payment / audit event | **PROHIBITED (Immutable)** | **PROHIBITED** | **PROHIBITED** | **PROHIBITED** | **PROHIBITED** | **PROHIBITED** |

> **Explicit Transparency Note (`CLAR-01`):** Current Phase 1.2 code (`collections.controller.ts`) implements "Manager requests reversal → Accountant approves" (preserving preparer≠approver), whereas Phase 1.14 Section 4 states "Primary Manager alone approves refunds and cancellations; Accountant prepares/requests corrections." Owner sign-off is required in `OWNER_DECISION_REGISTER.md` before changing or keeping `collections.controller.ts`.

---

## 2. Cross-System Consistency & Invariant Analysis

1. **Course Enrollment ↔ Payment Status ↔ Student Access:**
   - Online course enrollment requires `Payment.status === 'COMPLETED'` (for `Course.price > 0`); free courses (`price === 0`) allow direct enrollment.
   - `checkUserEnrollment` (`enrollment.ts:52-158`) enforces **both** `CourseEnrollment` existence AND teacher-scoped financial access (`StudentTeacher.accessStatus`).
   - **Consistency Risk (Pending `POL-01..04`):** Until refund revocation is approved and implemented, a refunded online payment leaves `CourseEnrollment` active.
2. **Online `Payment` ↔ Institutional `Cashbox` / `Collection` (Double-Counting Prevention):**
   - Online gateway payments MUST NEVER create `CashboxTransaction` or branch `Collection` entries.
   - Executive reports MUST clearly separate Institutional Branch Revenue (`Collection`) from Online Course Settlement (`Payment`) — currently `analytics.controller.ts:137` reads ONLY `Payment`, while `reports.controller.ts` reads ONLY Accounting Core (`Collection`), creating a split-view risk if executives assume `/api/analytics/admin` includes branch cashbox collections!
3. **Teacher Entitlements ↔ Refunds:**
   - If a paid student's collection/payment is later reversed or refunded, teacher payroll entitlement for that student must record a corresponding negative adjustment entry (never silently editing past closed payroll batches).
4. **Institution & Branch Isolation:**
   - Every financial entity (`Cashbox`, `Collection`, `ExpenseVoucher`, `CashboxReconciliation`, `BankTransaction`, `FinancialAuditEvent`, `Payment`) is scoped to `institutionId` (and `branchId` for branch cashboxes). No inter-branch cash transfers are permitted.
5. **Audit Log Integrity:**
   - All financial state transitions must emit immutable `FinancialAuditEvent` entries recording `actorUserId`, `actorRole`, `targetEntity`, `targetEntityId`, `oldState`, `newState`, and timestamp.
