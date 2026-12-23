# Phase 2.1.1 — Application Schema Dependency Map

**Date:** 2026-12-17

---

## Endpoint-to-Database Dependency Map

| Failing Endpoint | Controller / Handler | Required Missing DB Objects | Fully Explained by Schema Drift? |
| :--- | :--- | :--- | :---: |
| `GET /api/courses/` & `GET /api/courses/?page=1&limit=10&includeArchived=true` | `course.controller.ts:getCourses` | `Course.order`, `Lesson.order`, `Lesson.homeworkVideoUrl`, `Lesson.isPublished`, `Lesson.scheduledPublishAt`, `Lesson.prerequisiteAssessmentId`, `Lesson.prerequisitePassingScore` | **YES** (`BLK-01`) |
| `GET /api/courses/video-library` | `brdEducation.controller.ts:getCategorizedVideoLibrary` | `Course.order`, `Lesson.order`, `Lesson.homeworkVideoUrl`, `Lesson.isPublished`, `Lesson.scheduledPublishAt` | **YES** (`BLK-01`) |
| `GET /api/courses/offline-exams` | `brdEducation.controller.ts:listOfflineExams` | `OfflineCenterExam`, `OfflineCenterExamGrade` | **YES** (`BLK-02`) |
| `GET /api/courses/center-homework` & `POST /api/courses/center-homework` | `brdEducation.controller.ts:listCenterHomework` / `recordCenterHomework` | `CenterHomeworkStatus` enum, `CenterHomeworkRecord` | **YES** (`BLK-02`) |
| `GET /api/courses/offline-exams/student/:studentId` | `brdEducation.controller.ts:getStudentOfflineRecords` | `CenterHomeworkRecord`, `OfflineCenterExam`, `OfflineCenterExamGrade` | **YES** (`BLK-02`) |
| `PUT /api/courses/reorder`, `PUT /api/courses/:courseId/lessons/reorder`, `PATCH /api/courses/lessons/:id/publish-toggle` | `brdEducation.controller.ts` | `Course.order`, `Lesson.order`, `Lesson.isPublished`, `Lesson.scheduledPublishAt` | **YES** (`BLK-01`) |

## Compatibility of Phase 2.1 Source Changes

All 6 Phase 2.1 modified files (`analytics.controller.ts`, `user.controller.ts`, `brdSubscription.controller.ts`, `api.ts`, `course.service.ts`, `AuthContext.tsx`) are 100% compatible with both the current database schema and the post-sync schema.
