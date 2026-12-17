# Implementation Changelog (Phase 1.16)

| File | Change Type | Purpose |
|---|---|---|
| `services/course-service/src/controllers/brdEducation.controller.ts` | Modified (minimal backend compat) | Added `listOfflineExams` (`GET /offline-exams`) and `updateOfflineExam` (`PUT /offline-exams/:examId`) required by FR-09 frontend management UI. |
| `services/course-service/src/routes/course.routes.ts` | Modified | Mounted `GET /offline-exams` and `PUT /offline-exams/:examId` with `verifyToken` + `checkRole(['teacher', 'admin'])`. |
| `apps/frontend/src/app/services/brdEducation.service.ts` | Created | Typed API service integrating all FR-01..FR-09 backend endpoints (`userApi.get('/')` fixed after live browser E2E caught `/api/users/users` 404). |
| `apps/frontend/src/app/components/teacher/TeacherBrdContentManagerPage.tsx` | Created | Arabic RTL management UI for FR-01 (course/lecture reorder), FR-03 (course-grouped video library), FR-04 (manual hide/publish toggle), FR-05 (Cairo scheduled publish), FR-06 (authorized preview modal), FR-07 (prerequisite exam & score). |
| `apps/frontend/src/app/components/teacher/TeacherCenterTrackingPage.tsx` | Created | Arabic RTL management UI for FR-08 (center homework `COMPLETED`/`INCOMPLETE`/`MISSING` bulk entry & search) and FR-09 (offline center exam creation/listing & multi-student score entry with `0 <= score <= maxScore` validation). |
| `apps/frontend/src/app/components/student-shared/BrdUnifiedLecturePage.tsx` | Created | Arabic RTL unified student lecture page (FR-02: explanation video + homework video + PDF; FR-05 scheduled announcement with zero URLs; FR-07 prerequisite exam lock). |
| `apps/frontend/src/app/components/student-shared/StudentOfflineRecordsPage.tsx` | Created | Arabic RTL student/parent read-only view of center homework statuses (FR-08) and offline exam grades (FR-09). |
| `apps/frontend/src/app/components/teacher/TeacherDashboard.tsx` | Modified | Wired `/teacher/brd-content` and `/teacher/center-tracking` routes & sidebar links. |
| `apps/frontend/src/app/components/admin/AdminDashboard.tsx` | Modified | Wired `/admin/brd-content` and `/admin/center-tracking` routes & sidebar links. |
| `apps/frontend/src/app/components/student-online/StudentOnlineDashboard.tsx` | Modified | Wired `/student/online/lecture/:lessonId` and `/student/online/offline-records`. |
| `apps/frontend/src/app/components/student-center/StudentCenterDashboard.tsx` | Modified | Wired `/student/center/lecture/:lessonId`, `/student/center/offline-records`, and sidebar link. |
| `apps/frontend/src/app/test/BrdFr01Fr09Frontend.test.tsx` | Created | Automated Vitest component test suite covering FR-01..FR-09 UI, link security, and grade bounds validation (3/3 PASS). |
