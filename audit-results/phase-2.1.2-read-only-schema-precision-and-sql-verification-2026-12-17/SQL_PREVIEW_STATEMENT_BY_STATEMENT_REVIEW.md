# Phase 2.1.2 — SQL Preview Statement-by-Statement Review

**Date:** 2026-12-17  
**Verified File:** `audit-results/phase-2.1.1-read-only-schema-drift-and-git-reconciliation-2026-12-17/logs/prisma_migrate_diff_preview.sql` (`101` lines, **`20` SQL statements**)  
**Verdict:** **`SQL PREVIEW: VERIFIED`**

---

| Stmt # | Lines | Exact SQL Operation | Database Object | Current DB State | Intended State | Additive? | Existing Data Impact | Matches Approved Contract? |
| :-: | :-: | :--- | :--- | :--- | :--- | :---: | :--- | :---: |
| 1 | 2 | `CREATE TYPE` | `"CenterHomeworkStatus"` | Absent | Enum `('COMPLETED','INCOMPLETE','MISSING')` | YES | None | YES (FR-08) |
| 2 | 5 | `ALTER TABLE ADD COLUMN` | `"Course"."order"` | Absent | `INTEGER NOT NULL DEFAULT 0` | YES | None (`Course=0`) | YES (FR-01) |
| 3 | 8–13 | `ALTER TABLE ADD COLUMN` (6 cols) | `"Lesson".{homeworkVideoUrl, isPublished, order, prerequisiteAssessmentId, prerequisitePassingScore, scheduledPublishAt}` | All 6 absent | `TEXT`, `BOOLEAN NOT NULL DEFAULT true`, `INTEGER NOT NULL DEFAULT 0`, `TEXT`, `DECIMAL(5,2)`, `TIMESTAMP(3)` | YES | None (`Lesson=0`) | YES (FR-01..FR-07) |
| 4 | 16–28 | `CREATE TABLE` | `"CenterHomeworkRecord"` | Absent | Table + PK (`id`) | YES | None | YES (FR-08) |
| 5 | 31–43 | `CREATE TABLE` | `"OfflineCenterExam"` | Absent | Table + PK (`id`), `maxScore DECIMAL(6,2)` | YES | None | YES (FR-09) |
| 6 | 46–58 | `CREATE TABLE` | `"OfflineCenterExamGrade"` | Absent | Table + PK (`id`), `obtainedScore DECIMAL(6,2)` | YES | None | YES (FR-09) |
| 7 | 61 | `CREATE INDEX` | `CenterHomeworkRecord_institutionId_lessonId_idx` | Absent | B-tree index | YES | None | YES |
| 8 | 64 | `CREATE INDEX` | `CenterHomeworkRecord_institutionId_studentId_idx` | Absent | B-tree index | YES | None | YES |
| 9 | 67 | `CREATE UNIQUE INDEX` | `CenterHomeworkRecord_studentId_lessonId_key` | Absent | Unique `(studentId, lessonId)` | YES | None (new empty table) | YES |
| 10 | 70 | `CREATE INDEX` | `OfflineCenterExam_institutionId_teacherId_idx` | Absent | B-tree index | YES | None | YES |
| 11 | 73 | `CREATE INDEX` | `OfflineCenterExam_institutionId_examDate_idx` | Absent | B-tree index | YES | None | YES |
| 12 | 76 | `CREATE INDEX` | `OfflineCenterExamGrade_institutionId_studentId_idx` | Absent | B-tree index | YES | None | YES |
| 13 | 79 | `CREATE INDEX` | `OfflineCenterExamGrade_institutionId_examId_idx` | Absent | B-tree index | YES | None | YES |
| 14 | 82 | `CREATE UNIQUE INDEX` | `OfflineCenterExamGrade_examId_studentId_key` | Absent | Unique `(examId, studentId)` | YES | None (new empty table) | YES |
| 15 | 85 | `CREATE INDEX` | `Course_institutionId_order_idx` | Absent | B-tree `(institutionId, order)` | YES | None | YES |
| 16 | 88 | `CREATE INDEX` | `Lesson_courseId_order_idx` | Absent | B-tree `(courseId, order)` | YES | None | YES |
| 17 | 91 | `ALTER TABLE ADD CONSTRAINT FK` | `CenterHomeworkRecord_studentId_fkey` | Absent | `-> User(id) ON DELETE CASCADE` | YES | None | YES |
| 18 | 94 | `ALTER TABLE ADD CONSTRAINT FK` | `CenterHomeworkRecord_lessonId_fkey` | Absent | `-> Lesson(id) ON DELETE CASCADE` | YES | None | YES |
| 19 | 97 | `ALTER TABLE ADD CONSTRAINT FK` | `OfflineCenterExamGrade_examId_fkey` | Absent | `-> OfflineCenterExam(id) ON DELETE CASCADE` | YES | None | YES |
| 20 | 100 | `ALTER TABLE ADD CONSTRAINT FK` | `OfflineCenterExamGrade_studentId_fkey` | Absent | `-> User(id) ON DELETE CASCADE` | YES | None | YES |

**Implicit / Hidden / Destructive Changes Found:** **ZERO (`0`)**.
