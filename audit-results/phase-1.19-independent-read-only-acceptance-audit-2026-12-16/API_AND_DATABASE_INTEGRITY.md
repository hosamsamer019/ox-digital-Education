# Phase 1.19 — API & Database Integrity Audit

- **Decimal Precision (`Decimal(6,2)` / `Decimal(5,2)`):** Verified `MAX_OFFLINE_SCORE = 9999.99`, `max(999.99)` on `prerequisitePassingScore`, exact hundredths validation, and `47.25` round-trip persistence in PostgreSQL (`BROWSER-J2` + `BROWSER-J4` screenshots).
- **Offline Exam Update Integrity:** `updateOfflineExam` (`brdEducation.controller.ts:712-724`) queries highest recorded `obtainedScore` and rejects `maxScore < highest` with `400 MAX_SCORE_BELOW_EXISTING_GRADE`.
- **Strict Parsing:** `parseStrictNumber` and `parseStrictIsoDate` block `null`/`""`/`false` coercion to `0` or `1970-01-01`.
- **Atomic Bulk Saves:** `recordCenterHomework` and `recordOfflineExamGrades` pre-validate up to 500 entries, reject atomically on any validation error (`400`), and persist via `db.$transaction(...)`.
- **Historical Record Preservation:** `deleteLesson` soft-deletes (`deletedAt: new Date(), isPublished: false`), preserving `CenterHomeworkRecord` history.
- **Pre-Change Backup Verified:** `logs/pre_p118_disposable_db_backup.sql` exists on disk (**191,377 bytes**).
- **Zero Financial Schema Changes:** `packages/database/prisma/schema.prisma` was untouched in Phase 1.18.
