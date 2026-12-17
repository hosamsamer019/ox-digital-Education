# Phase 1.20 — Proposed Next Development Phases

> **Governance Note:** None of the phases below are currently authorized. Every phase requires separate explicit owner approval before implementation begins.

---

## Proposed Phase 2.0 (HIGHEST PRIORITY) — Non-Financial Stability, Broken-UI Repair & Deferred Low Maintenance
- **Objective:** Eliminate all confirmed broken non-financial UI/route bugs and close all 4 deferred Phase 1.18/1.19 Low findings.
- **Included Requirements:** `NF-01..NF-09`, `NF-11`, `LOW-03..LOW-06`.
- **Excluded Requirements:** All financial schema changes (`FIN-2A-01..04`), accounting workflow changes (`FIN-WF-01..02`), Phase 2A migrations, real payment activation, multi-branch/multi-teacher/Assistant features, production deployment.
- **Dependencies:** None (100% unblocked; zero pending owner policy values required).
- **Risks:** Very Low (localized frontend/route edits; zero schema changes).
- **Acceptance Criteria:** `<Toaster />` mounted & tested; `/api/courses/uploads` reachable; `FinancialRestrictedPage` loop & `AccountantReportsPage` key fixed; dead admin/teacher buttons wired or cleanly scoped; `LOW-03..06` closed; `tsc --noEmit` + `vite build` + Vitest + live browser E2E passing.
- **Authorization Status:** **REQUIRES SEPARATE EXPLICIT OWNER APPROVAL**.

---

## Proposed Phase 2.1 — Owner Policy Closure & Phase 2A Financial Core Consolidation
- **Objective:** Execute the finalized Phase 2A financial schema hardening and align institutional accounting workflows with approved owner policies (`CLAR-01`, `POL-01..08`).
- **Included Requirements:** `FIN-2A-01..04` (`WebhookEvent`, provider-scoped uniqueness, `Payment.course` FK, `Float` → `Decimal(12,2)`), `FIN-WF-01` (`CLAR-01` reversal alignment + `ApprovalsPage` queue), `FIN-WF-02` (unified executive financial reporting), and policy implementation once `DEC-01..07` are provided.
- **Excluded Requirements:** Real payment gateway activation, multi-branch splits (`POL-07B`), `Cashbox.ownerTeacherId` (`CLAR-02`), multi-teacher/Assistant roles.
- **Dependencies:** Owner answers to `DEC-01..DEC-07` + verified `pg_dump` backup + read-only duplicate/orphan/precision SQL audit.
- **Risks:** High (financial monetary precision & schema migration — requires strict rollback verification).
- **Acceptance Criteria:** Zero financial sum drift pre- vs post-migration; `P2002` & concurrent webhook idempotency verified on real PostgreSQL; `CLAR-01` dual-control verified end-to-end; all 5 services compile & pass regression suites.
- **Authorization Status:** **NOT AUTHORIZED (Requires Owner Decisions `DEC-01..07` + Explicit Phase 2A Authorization)**.

---

## Proposed Phase 2.2 — UX Performance, Localization & Pre-Deployment Infrastructure Hardening
- **Objective:** Resolve pagination/N+1 performance, bilingual RTL/LTR polish, Prisma migration ordering (`20261105`/`20261106`), RLS coverage, CI security gates, and containerized staging/load verification (`REQ-30`, `REQ-31`).
- **Included Requirements:** `NF-10`, `NF-12`, `NF-13`, `NF-14`, `ACT-01..05`.
- **Excluded Requirements:** Production deployment without separate go-live sign-off; real payment activation without separate approval.
- **Dependencies:** Proposed Phase 2.0 and (for clean migration ordering) Proposed Phase 2.1.
- **Risks:** Medium (migration history ordering must be validated on a fresh disposable DB).
- **Acceptance Criteria:** Fresh `prisma migrate deploy` succeeds cleanly; paginated tables & N+1 fixes verified; English LTR & Arabic RTL clean; staging & load tests (`REQ-30`, `REQ-31`) pass.
- **Authorization Status:** **NOT AUTHORIZED (Requires Separate Approval)**.
