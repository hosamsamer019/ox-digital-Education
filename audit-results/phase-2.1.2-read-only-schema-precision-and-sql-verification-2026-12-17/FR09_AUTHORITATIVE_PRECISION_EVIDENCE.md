# Phase 2.1.2 — FR-09 Authoritative Precision Evidence

**Date:** 2026-12-17  
**Verdict:** **`FR-09 PRECISION CONTRACT: VERIFIED`** — Authoritative accepted precision is **`Decimal(6,2)` (`0.00` to `9999.99`, max 2 decimal places)**.

---

## 1. Historical Evidence Across Accepted Project Phases

A full repository search across `packages/`, `services/`, `apps/`, and `audit-results/` found **zero occurrences of `Decimal(8,2)`** anywhere in the codebase or accepted audit history. Every accepted phase from 1.15 through 1.19 explicitly established, audited, tested, and accepted **`Decimal(6,2)`**:

1. **Phase 1.15 (`BRD_REQUIREMENTS_MATRIX.md:13`):** Defined `model OfflineCenterExam` & `OfflineCenterExamGrade` as `Decimal(6,2)` with strict `0 <= score <= maxScore` hundredths validation (`AC-08: PASS`).
2. **Phase 1.17 Independent Audit (`BACKEND_API_AND_DATABASE_AUDIT.md:21,28`, `FINDINGS_REGISTER.md:19`, `REPOSITORY_AND_CHANGE_INTEGRITY.md:32-33`):** Audited `Decimal(6,2)` and raised `HIGH-03` specifically requiring `maxScore <= 9999.99` to align backend validation with `Decimal(6,2)` and `prerequisitePassingScore <= 999.99` to align with `Decimal(5,2)`.
3. **Phase 1.18 Remediation (`API_AND_DATABASE_INTEGRITY_REPORT.md:3`, `FR01_FR09_IMPLEMENTATION_MATRIX.md:13`, `HIGH_FINDINGS_REMEDIATION.md:9`):** Implemented `MAX_OFFLINE_SCORE = 9999.99` (`Decimal(6,2)`), rejected lowering `maxScore` below existing recorded grades (`400 MAX_SCORE_BELOW_EXISTING_GRADE`), and verified `47.25` end-to-end in PostgreSQL.
4. **Phase 1.19 Independent Read-Only Acceptance Audit (`API_AND_DATABASE_INTEGRITY.md:3`, `BRD_FR01_FR09_ACCEPTANCE_MATRIX.md:13`):** Independently verified `Decimal(6,2)` / `MAX_OFFLINE_SCORE = 9999.99`, signed off by the owner in `OWNER_ACCEPTANCE_RECORD_PHASE_1_18.md`.

## 2. Conclusion on the `Decimal(8,2)` Reference

The mention of `Decimal(8,2)` in the Phase 2.1.1 prompt was an **earlier prompt/documentation inconsistency**, NOT an accepted FR-09 requirement or an implementation regression. `Decimal(6,2)` is the authoritative owner-accepted FR-09 contract.
