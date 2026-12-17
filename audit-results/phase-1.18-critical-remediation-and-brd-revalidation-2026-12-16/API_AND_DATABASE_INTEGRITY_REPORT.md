# Phase 1.18 — API & Database Integrity Report

- **Decimal Precision (`Decimal(6,2)` & `Decimal(5,2)`):** `OfflineCenterExam.maxScore` and `OfflineCenterExamGrade.obtainedScore` enforce `0..9999.99` with max 2 decimal places (`47.25` verified end-to-end in PostgreSQL). `Lesson.prerequisitePassingScore` enforces `0..999.99`.
- **Offline Exam Integrity (`HIGH-03`):** `PUT /api/courses/offline-exams/:examId` checks `offlineCenterExamGrade.findFirst({ orderBy: { obtainedScore: 'desc' } })` and rejects lowering `maxScore` below any recorded student grade (`400 MAX_SCORE_BELOW_EXISTING_GRADE`).
- **Strict Parsing (`MED-01`):** `parseStrictNumber` and `parseStrictIsoDate` eliminate `null`/`""` -> `0` / `1970-01-01` coercion.
- **Atomic Bulk Saves (`MED-02`):** `recordCenterHomework` and `recordOfflineExamGrades` pre-validate up to `500` records, reject atomically on any invalid item, and persist via `db.$transaction(...)`.
- **Historical Preservation (`MED-08`):** `deleteLesson` performs soft-delete (`deletedAt`, `isPublished: false`) instead of cascading delete, preserving `CenterHomeworkRecord` history.
- **HLS Media Preservation (Adversarial Review Fix):** `activeMediaId` and `activeMedia` preserved in `getLessonDetails`, `getCourseDetails`, and `streamLessonHls`.
- **Zero Financial Schema Changes:** `packages/database/prisma/schema.prisma` was untouched in Phase 1.18.
