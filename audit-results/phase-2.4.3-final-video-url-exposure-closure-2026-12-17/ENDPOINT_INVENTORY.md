# Phase 2.4.3 — Student-Facing & Related Endpoint Inventory

All endpoints across `services/course-service`, `services/analytics-service`, and `services/user-service` that return courses, lessons, video library, playback tickets/streams, uploads, or student dashboards/progress were inventoried and audited for `videoUrl`, `homeworkVideoUrl`, and `activeMedia` (`canonicalSource`, `masterPlaylistKey`) exposure.

| # | Method & Path | Service / Controller | Student Accessible? | Returns Video Metadata? | Final Classification |
|---|---|---|---|---|---|
| 1 | `GET /api/courses` | `course-service` / `getCourses` | Yes (enrolled) | Yes (sanitized descriptors only) | **CLOSED** |
| 2 | `GET /api/courses/:id` | `course-service` / `getCourseDetails` | Yes (enrolled) | Yes (sanitized descriptors + `hasActiveHls` boolean) | **CLOSED** |
| 3 | `GET /api/courses/lessons` | `course-service` / `getLessons` | Yes (enrolled) | Yes (sanitized descriptors only) | **CLOSED** |
| 4 | `GET /api/courses/lessons/:id` | `course-service` / `getLessonDetails` | Yes (enrolled) | Yes (sanitized descriptors + `hasActiveHls` boolean) | **CLOSED** |
| 5 | `GET /api/courses/available` | `course-service` / `getAvailableCourses` | Yes | No (`_count.lessons` only) | **CLOSED** |
| 6 | `GET /api/courses/student/stats` | `course-service` / `getStudentCourseStats` | Yes | No (aggregate counts only) | **CLOSED** |
| 7 | `GET /api/courses/video-library` | `course-service` / `getCategorizedVideoLibrary` | No (403 staff-only) | Staff only (raw URLs for Teacher/PM) | **CLOSED** |
| 8 | `GET /api/courses/lessons/:id/preview` | `course-service` / `previewLessonVideo` | No (403 staff-only) | Staff only (raw URLs for Teacher/PM) | **CLOSED** |
| 9 | `GET /api/courses/lessons/:id/video-ticket` | `course-service` / `generateLessonVideoTicket` | Yes (enrolled + AVAILABLE) | No (`{ ticket }` only) | **CLOSED** |
| 10 | `GET/HEAD /api/courses/lessons/:id/stream` | `course-service` / `streamLessonVideo` | Yes (video-stream ticket) | Proxied media bytes only (no URLs/redirects) | **CLOSED** |
| 11 | `GET /api/courses/lessons/:id/hls/*` | `course-service` / `streamLessonHls` | Yes (video-stream ticket) | Proxied HLS manifests/segments only | **CLOSED** |
| 12 | `GET /api/courses/center-homework` | `course-service` / `listCenterHomework` | Yes (self) | No (`lesson: { id, title, order, courseId }`) | **CLOSED** |
| 13 | `GET /api/courses/offline-exams/student/:studentId` | `course-service` / `getStudentOfflineRecords` | Yes (self) | No (`lesson: { id, title, order, courseId }`) | **CLOSED** |
| 14 | `POST /api/courses/lessons/:id/progress` | `course-service` / `updateVideoProgress` | Yes (enrolled + AVAILABLE) | No (`videoProgress` row only) | **CLOSED** |
| 15 | `POST /api/courses/lessons/:id/events` | `course-service` / `postLessonEvents` | Yes (enrolled) | No (`{ message, progress }` only) | **CLOSED** |
| 16 | `GET /api/courses/uploads` | `course-service` / `getUploads` | No (403 staff-only) | Staff only | **CLOSED** |
| 17 | `GET /api/upload/:id/status` | `course-service` / `getUploadStatus` | Ownership-gated (`userId`) | Owner only (students cannot create uploads) | **CLOSED** |
| 18 | `GET /api/analytics/student/{overview,charts,recent,report/:studentId}` | `analytics-service` / `analytics.controller.ts` | Yes (self) | No (`lesson: { id, title, courseId, course }`) | **CLOSED** |
| 19 | `GET /api/users/risks` | `user-service` / `getRisks` | No (403 staff-only) | No (`lesson: { id, title, progress }`) | **CLOSED** |
