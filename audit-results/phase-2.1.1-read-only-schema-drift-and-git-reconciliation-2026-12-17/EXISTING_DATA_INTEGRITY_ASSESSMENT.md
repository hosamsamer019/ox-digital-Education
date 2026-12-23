# Phase 2.1.1 — Existing Data Integrity Assessment

**Date:** 2026-12-17

---

## Integrity & Compatibility Findings

| Check | Verified Finding |
| :--- | :--- |
| **Foreign Key Target Validity** | All 4 new FKs reference verified existing primary keys (`User.id`, `Lesson.id`, `OfflineCenterExam.id`). |
| **Orphan Record Risk** | **Zero** — all 4 FKs are on 3 brand-new empty tables (`CenterHomeworkRecord`, `OfflineCenterExam`, `OfflineCenterExamGrade`). |
| **Non-Null Columns & Defaults** | `Course.order` (`DEFAULT 0`), `Lesson.order` (`DEFAULT 0`), and `Lesson.isPublished` (`DEFAULT true`) have safe defaults; additionally `Course = 0` and `Lesson = 0` rows exist in `ox_digital_disposable_verify`. |
| **Unique Constraint Duplicate Risk** | **Zero** — `UNIQUE(studentId, lessonId)` and `UNIQUE(examId, studentId)` are created on brand-new empty tables. |
| **Existing Table Restructuring** | **None** — zero existing columns altered, dropped, or re-typed. |
| **Deletion Cascade Impact** | `ON DELETE CASCADE` applies only to the 3 new child tables when a parent `User`, `Lesson`, or `OfflineCenterExam` is hard-deleted (cannot affect existing rows). |
| **One-Branch / One-Teacher Model** | Fully preserved; `OfflineCenterExam` scopes by `institutionId` + `teacherId` without introducing multi-branch or Assistant structures. |
| **Center Students Without `CourseEnrollment`** | Fully supported — `CenterHomeworkRecord` and `OfflineCenterExamGrade` reference `User(id)` directly without requiring `CourseEnrollment`. |
| **Decimal Precision Transparency** | `OfflineCenterExam.maxScore` and `OfflineCenterExamGrade.obtainedScore` are `DECIMAL(6,2)` in `schema.prisma` (max `9999.99`), rather than `DECIMAL(8,2)`. Documented accurately without altering `schema.prisma`. |
| **Parent / Student / Teacher Isolation** | Preserved via `institutionId` columns and composite indexes on all 3 new tables. |
