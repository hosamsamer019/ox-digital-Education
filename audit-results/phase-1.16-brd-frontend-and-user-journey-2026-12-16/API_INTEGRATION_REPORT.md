# API Integration Report (Phase 1.16)

**Frontend Service:** `apps/frontend/src/app/services/brdEducation.service.ts`

| Method | Endpoint | HTTP Status Verified | Auth / Role Enforcement | Integration Defect Caught & Fixed |
|---|---|---|---|---|
| `reorderCourses` | `PUT /api/courses/reorder` | `200` / `400` / `403` | Teacher / Primary Manager | Verified |
| `reorderLessons` | `PUT /api/courses/:courseId/lessons/reorder` | `200` / `400` / `403` | Teacher / Primary Manager | Verified in `JOURNEY-A` |
| `getVideoLibrary` | `GET /api/courses/video-library` | `200` / `403` | Teacher / Primary Manager (`403` students) | Verified in `JOURNEY-A` |
| `toggleLessonPublish` | `PATCH /api/courses/lessons/:id/publish-toggle` | `200` / `403` | Teacher / Primary Manager | Verified in `JOURNEY-A` |
| `previewLesson` | `GET /api/courses/lessons/:id/preview` | `200` / `403` | Teacher / Primary Manager (`403` students/parents) | Verified in `JOURNEY-A` |
| `updateLesson` | `PUT /api/courses/lessons/:id` | `200` / `400` / `403` | Teacher / Primary Manager | Verified |
| `getLessonDetails` | `GET /api/courses/lessons/:id` | `200` / `403` (`LESSON_HIDDEN`, `PREREQUISITE_EXAM_REQUIRED`) | Enrolled student + server-side schedule/exam guard | Verified in `JOURNEY-B` |
| `getStudents` | `GET /api/users/` (`userApi.get('/')`) | `200` | Teacher / Primary Manager | **BUG CAUGHT LIVE:** Initially called `userApi.get('/users')` → `/api/users/users` (`404`); fixed to `userApi.get('/')`. |
| `recordCenterHomeworkBulk` | `POST /api/courses/center-homework/bulk` | `200` / `400` / `403` | Teacher / Primary Manager | Verified in `JOURNEY-C-D` |
| `listCenterHomework` | `GET /api/courses/center-homework` | `200` / `403` | Staff / Student (self) / Parent (linked child) | Verified |
| `listOfflineExams` / `createOfflineExam` / `updateOfflineExam` | `GET/POST/PUT /api/courses/offline-exams` | `200` / `201` / `400` / `403` | Teacher / Primary Manager | Minimal backend `GET`/`PUT` added per Sec 4 authorization; verified in `JOURNEY-C-D` |
| `recordOfflineExamGradesBulk` | `POST /api/courses/offline-exams/:examId/grades/bulk` | `200` / `400` / `403` | Teacher / Primary Manager | Verified in `JOURNEY-C-D` |
| `getStudentOfflineRecords` | `GET /api/courses/offline-exams/student/:studentId` | `200` / `403` | Staff / Student (self) / Parent (linked child) | Verified in `JOURNEY-E` |
