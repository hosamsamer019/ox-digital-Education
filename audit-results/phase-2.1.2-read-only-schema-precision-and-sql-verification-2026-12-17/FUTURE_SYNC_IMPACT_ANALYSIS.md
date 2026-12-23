# Phase 2.1.2 — Future Synchronization Impact Analysis

**Date:** 2026-12-17

---

## Clear Separation of Future Sync Impact

- **A. Proposed Prisma Source Correction:** **None required** (`Decimal(6,2)` is already consistent across Prisma, backend, frontend, tests, and accepted Phase 1.15–1.19 records).
- **B. Proposed Database Synchronization Operations:** The exact **20 strictly additive SQL statements** (`25` logical schema objects) verified in `SQL_PREVIEW_STATEMENT_BY_STATEMENT_REVIEW.md` (`1` enum, `7` columns across `Course`/`Lesson`, `3` new tables, `10` indexes/unique constraints, `4` foreign keys).
- **C. Operations Modifying an Existing Database Object:** Only the 2 additive `ALTER TABLE ... ADD COLUMN` statements (`Course.order` + 6 `Lesson.*` columns) and their 2 non-unique B-tree indexes (`Course_institutionId_order_idx`, `Lesson_courseId_order_idx`). **Zero** existing columns, types, defaults, or constraints are altered or dropped.
- **D. Operations Affecting Existing Records:** **None** — `Course` and `Lesson` have `0` rows in `ox_digital_disposable_verify`, and all other existing tables (`User`, `Institution`, `Branch`, etc.) are untouched.
- **Expected Runtime Outcome After Owner-Approved Sync:** Immediately unblocks Failures B, C, D, and E (`GET /api/courses/`, `GET /api/courses/?page=1&limit=10&includeArchived=true`, `GET /api/courses/video-library`, `GET /api/courses/offline-exams`, `/api/courses/center-homework`).
