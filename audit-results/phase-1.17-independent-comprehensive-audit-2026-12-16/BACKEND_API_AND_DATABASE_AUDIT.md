# Phase 1.17 — Backend API & Database Audit

## 1. Inspected Backend Files
- `services/course-service/src/controllers/brdEducation.controller.ts`
- `services/course-service/src/controllers/course.controller.ts`
- `services/course-service/src/routes/course.routes.ts`
- `services/course-service/src/middlewares/auth.middleware.ts`
- `services/user-service/src/controllers/user.controller.ts`
- `packages/database/prisma/schema.prisma`

## 2. Audit of Phase 1.16 New API Additions

### `GET /api/courses/offline-exams` (`brdEducation.controller.ts:539-567`)
- **Authorization:** `verifyToken`, `checkRole(['teacher', 'admin'])` (requires `isPrimaryManager` for admin).
- **Institution Isolation:** Enforced via `getAuthorizedInstitutionId(req)` (fail-closed `403`).
- **Defect (MEDIUM-03):** Non-PM teachers filter by `teacherId: req.user.userId`, so exams created by Primary Manager (`teacherId = PM.userId`) are invisible to the institution's Teacher.
- **Defect (LOW-02):** Catch block returns raw `error: err.message` in HTTP 500 responses.

### `PUT /api/courses/offline-exams/:examId` (`brdEducation.controller.ts:569-609`)
- **Authorization & Isolation:** Enforces `checkRole(['teacher', 'admin'])`, `institutionId`, and `teacherId` (for non-PM).
- **Defect (HIGH-03):** Updates `maxScore` without checking whether existing `OfflineCenterExamGrade.obtainedScore` rows exceed the new `maxScore`, enabling corrupted records (`obtainedScore > maxScore`). Also does not enforce `maxScore <= 9999.99` (`Decimal(6,2)` overflow -> 500).
- **Defect (MEDIUM-01):** `new Date(req.body.examDate)` coerces `null` to `1970-01-01T00:00:00.000Z` without rejecting non-string/null values.

## 3. Core Backend & Database Integrity Findings

1. **CRITICAL-01 / CRITICAL-02 / CRITICAL-03 (`course.controller.ts`):** `getCourses` (`:133-225`), `getLessons` (`:648-714`), `generateLessonVideoTicket` (`:1920-1951`), `streamLessonVideo` (`:1953-2049`), and `streamLessonHls` (`:2138-2349`) never invoke `evaluateLessonAccessForStudent` and never filter `deletedAt: null`.
2. **HIGH-02 (`course.controller.ts:88-91, 108-111, 2042`):** Lesson URLs accept arbitrary strings including `javascript:` and `data:`, and `streamLessonVideo` calls `res.redirect(lesson.videoUrl)`.
3. **HIGH-03 (`schema.prisma:323, 1941, 1956`, `course.controller.ts:95, 115`):** `Lesson.prerequisitePassingScore` is `Decimal(5,2)` (max `999.99`) while Zod allows `.max(1000)`. `OfflineCenterExam.maxScore` (`Decimal(6,2)`) has no upper-bound validation.
4. **HIGH-04 (`brdEducation.controller.ts:89-123`, `course.controller.ts:1311`, `schema.prisma:322`):** `prerequisitePassingScore = null` evaluates to `0`; `cheatingDetected` attempts not excluded; no FK on `prerequisiteAssessmentId`; `updateLesson` does not validate institution ownership of `prerequisiteAssessmentId`.
5. **HIGH-06 (`course.controller.ts:1253-1266`):** `createLesson` triggers `notifyCourseStudents` even when `isPublished === false` or `scheduledPublishAt` is in the future.
6. **MEDIUM-01 (`brdEducation.controller.ts:640`):** `Number(entry?.obtainedScore)` coerces `null`/`""`/`false` to `0.00`.
7. **MEDIUM-02 (`brdEducation.controller.ts:397-447, 631-679`):** Bulk homework and grade saves run sequential upserts outside `$transaction` with no batch size limit.
8. **MEDIUM-05 (`course.controller.ts:1350-1360`):** `updateLesson` updates `lessonQuiz` by `q.id` without verifying `lessonId === id`.
9. **MEDIUM-06 (`user.controller.ts:124-169`):** `getUsers` clobbers `whereClause.OR` search filter for `TEACHER` and `PARENT`, does not filter `deletedAt: null`, and hides un-enrolled center students from `TEACHER`.
10. **MEDIUM-08 (`course.controller.ts:1556`):** `deleteLesson` hard-deletes lessons, cascading and destroying `CenterHomeworkRecord` history.
