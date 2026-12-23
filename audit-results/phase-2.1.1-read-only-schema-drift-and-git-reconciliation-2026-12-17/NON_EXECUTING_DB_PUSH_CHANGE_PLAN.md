# Phase 2.1.1 — Non-Executing `db push` Change Plan

**Date:** 2026-12-17  
**Tool Used:** Official `prisma migrate diff --from-url <local_verify_db> --to-schema-datamodel packages/database/prisma/schema.prisma --script` (Prisma `5.22.0`, read-only, exit code `0`, archived at `logs/prisma_migrate_diff_preview.sql`).  
**Execution Status:** **NOT EXECUTED** (strictly preview only).

---

## Verified Operation Classification (22 Statements Total)

| Category | Count | Objects | Additive? | Existing Data Impact | Backfill Needed? | Failure Risk on Existing Rows? |
| :--- | :---: | :--- | :---: | :--- | :---: | :---: |
| **OTHER (`CREATE TYPE`)** | `1` | `CenterHomeworkStatus` enum | **YES** | None | No | None |
| **ADD COLUMN** | `7` | `Course.order` (`INT NOT NULL DEFAULT 0`), `Lesson.order` (`INT NOT NULL DEFAULT 0`), `Lesson.isPublished` (`BOOLEAN NOT NULL DEFAULT true`), `Lesson.homeworkVideoUrl`, `Lesson.prerequisiteAssessmentId`, `Lesson.prerequisitePassingScore`, `Lesson.scheduledPublishAt` | **YES** | None (`Course=0`, `Lesson=0`; defaults safe even for populated tables) | No | None |
| **ADD TABLE** | `3` | `CenterHomeworkRecord`, `OfflineCenterExam`, `OfflineCenterExamGrade` | **YES** | None (brand-new empty tables) | No | None |
| **ADD INDEX** | `8` | 2 on `CenterHomeworkRecord`, 2 on `OfflineCenterExam`, 2 on `OfflineCenterExamGrade`, `Course(institutionId, order)`, `Lesson(courseId, order)` | **YES** | None | No | None |
| **ADD UNIQUE CONSTRAINT** | `2` | `CenterHomeworkRecord(studentId, lessonId)`, `OfflineCenterExamGrade(examId, studentId)` | **YES** | None (new empty tables) | No | None |
| **ADD FOREIGN KEY** | `4` | `CenterHomeworkRecord.{studentId,lessonId}`, `OfflineCenterExamGrade.{examId,studentId}` | **YES** | None (new empty tables referencing verified existing PKs) | No | None |
| **ALTER COLUMN / CHANGE TYPE / CHANGE DEFAULT** | **`0`** | None | N/A | None | No | None |
| **DROP / DESTRUCTIVE** | **`0`** | None | N/A | None | No | None |

## Source Distinction

All 22 DDL statements above are **verified directly from Prisma Schema Engine 5.22.0** (`logs/prisma_migrate_diff_preview.sql`), not inferred.
