# Phase 1.20 — Financial & Phase 2A Boundaries

- **Phase 2A Technical Specification:** **COMPLETE** (`audit-results/phase-1.15-policy-closure-and-brd-fr01-fr09-2026-12-16/PHASE_2A_TECHNICAL_SPEC_FINAL.md`).
- **Phase 2A Implementation Status:** **NOT AUTHORIZED**.
- **Real Payment Gateway Activation Status:** **NOT AUTHORIZED**.

## Approved Financial Boundaries (Binding — Must Not Be Reopened)
1. **Single Authoritative Institutional Accounting Core** — manual collections only (`CASH`, `POS`, `BANK_TRANSFER`, `MIXED`).
2. **Legacy Online Payment Gateways (Stripe, Paymob, Fawry)** — preserved separately for educational online payments; NOT activated inside institutional accounting (`POL-08`).
3. **Single Cashbox (`CLAR-02`)** — exactly 1 cashbox for the single current branch; `Cashbox.ownerTeacherId` permanently rejected.
4. **No Multi-Branch Splits (`POL-07B`)** — `BankTransactionAllocation` permanently excluded under 1-branch scope.
5. **Reversal Dual-Control (`CLAR-01`)** — Accountant requests reversal with reason; **Primary Manager alone approves & executes** (existing `collections.controller.ts` requires alignment in a separately authorized financial phase).
6. **Zero Direct Cashbox Discrepancy Adjustments (`POL-06`)** — mandatory documented investigation and review.
7. **Unused-Lesson Refund Basis (`POL-02..POL-04`)** and **Delivered-Lesson Teacher Compensation (`POL-07A`)**.

## Prerequisites Before Phase 2A Can Be Authorized
1. Owner supplies pending values in `OWNER_DECISIONS_PENDING.md` (`DEC-01`..`DEC-07`).
2. Separate explicit written authorization for Phase 2A schema migrations (`FIN-2A-01..04`) and accounting workflow alignment (`FIN-WF-01..02`).
3. Verified `pg_dump --format=custom` backup + read-only duplicate/orphan/precision SQL audit on target database.
