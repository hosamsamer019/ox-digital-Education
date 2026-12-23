# Phase 2.1.1 — BLK-02 Missing Tables and Relations Analysis

**Date:** 2026-12-17

---

## 1. Missing Enum: `CenterHomeworkStatus`

- **Values:** `'COMPLETED'`, `'INCOMPLETE'`, `'MISSING'`
- **Status in DB:** Absent (verified against all 32 existing enums in `logs/db_readonly_catalog.log`).

## 2. `CenterHomeworkRecord`

- **Primary Key:** `id TEXT NOT NULL` (`@default(uuid())`)
- **Columns:** `institutionId TEXT NOT NULL`, `studentId TEXT NOT NULL`, `lessonId TEXT NOT NULL`, `status CenterHomeworkStatus NOT NULL`, `notes TEXT NULL`, `recordedById TEXT NOT NULL`, `recordedAt TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP`, `updatedAt TIMESTAMP(3) NOT NULL`
- **Unique Constraint:** `CenterHomeworkRecord_studentId_lessonId_key` (`studentId`, `lessonId`)
- **Indexes:** `(institutionId, lessonId)`, `(institutionId, studentId)`
- **Foreign Keys:**
  - `studentId -> User(id) ON DELETE CASCADE ON UPDATE CASCADE` (`User.id` verified present)
  - `lessonId -> Lesson(id) ON DELETE CASCADE ON UPDATE CASCADE` (`Lesson.id` verified present)
- **Ownership & Isolation:** Explicit `institutionId` tenant scope + `recordedById` audit field; links directly to `User` (does **not** require `CourseEnrollment`, supporting Center students seamlessly).

## 3. `OfflineCenterExam`

- **Primary Key:** `id TEXT NOT NULL` (`@default(uuid())`)
- **Columns:** `institutionId TEXT NOT NULL`, `teacherId TEXT NOT NULL`, `name TEXT NOT NULL`, `examDate TIMESTAMP(3) NOT NULL`, `maxScore DECIMAL(6,2) NOT NULL`, `createdById TEXT NOT NULL`, `createdAt TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP`, `updatedAt TIMESTAMP(3) NOT NULL`
- **Indexes:** `(institutionId, teacherId)`, `(institutionId, examDate)`
- **Foreign Keys:** None outbound (referenced by `OfflineCenterExamGrade.examId`).
- **Precision Note:** `schema.prisma` defines `maxScore` as `DECIMAL(6,2)` (range up to `9999.99`), not `DECIMAL(8,2)`. Documented transparently for owner awareness; sufficient for all academic exam scores.

## 4. `OfflineCenterExamGrade`

- **Primary Key:** `id TEXT NOT NULL` (`@default(uuid())`)
- **Columns:** `institutionId TEXT NOT NULL`, `examId TEXT NOT NULL`, `studentId TEXT NOT NULL`, `obtainedScore DECIMAL(6,2) NOT NULL`, `notes TEXT NULL`, `recordedById TEXT NOT NULL`, `recordedAt TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP`, `updatedAt TIMESTAMP(3) NOT NULL`
- **Unique Constraint:** `OfflineCenterExamGrade_examId_studentId_key` (`examId`, `studentId`)
- **Indexes:** `(institutionId, studentId)`, `(institutionId, examId)`
- **Foreign Keys:**
  - `examId -> OfflineCenterExam(id) ON DELETE CASCADE ON UPDATE CASCADE`
  - `studentId -> User(id) ON DELETE CASCADE ON UPDATE CASCADE` (`User.id` verified present)
- **Precision Note:** `obtainedScore` is `DECIMAL(6,2)` matching `OfflineCenterExam.maxScore`.
