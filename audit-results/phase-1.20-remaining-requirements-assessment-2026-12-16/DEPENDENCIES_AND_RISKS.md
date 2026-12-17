# Phase 1.20 — Dependencies & Risks Register

| Risk / Dependency ID | Category | Description | Mitigation |
|---|---|---|---|
| **RISK-01** | Policy Blocker | Starting Phase 2A before owner supplies `DEC-01..07` would force inventing business rules (prohibited). | Sequence Proposed Phase 2.0 (zero policy blockers) first while owner reviews `DEC-01..07`. |
| **RISK-02** | Migration Safety | `packages/database/prisma/migrations/` has an existing ordering conflict (`20261105` before `20261106`) that breaks fresh `prisma migrate deploy`. | Resolve migration ordering strictly on a fresh disposable DB before any Phase 2A or staging migration. |
| **RISK-03** | Financial Precision | Converting `Payment.amount` & `Course.price` from `Float` to `Decimal(12,2)` can cause rounding drift if historical values have >2 decimal places. | Run mandatory read-only SQL precision audit + obtain explicit owner rounding approval (`DEC-07`) + `pg_dump --format=custom` backup first. |
| **RISK-04** | Silent UX Failures | Unmounted `<Toaster />` (`NF-01`) silently drops error/success toast messages across 19+ pages, masking runtime failures from teachers, accountants, and students. | Fix immediately in Proposed Phase 2.0. |
| **RISK-05** | Scope Creep | Historical BRD/docs reference multi-branch, multi-teacher, and Assistant concepts. | Enforce permanent **1 branch, 1 teacher, no Assistant** gate on every future phase unless a separate scope-change approval is issued. |
