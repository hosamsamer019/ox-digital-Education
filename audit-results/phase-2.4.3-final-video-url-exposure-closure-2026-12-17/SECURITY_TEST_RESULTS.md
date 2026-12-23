# Phase 2.4.3 — Security Test Results

## 1. New Phase 2.4.3 Video URL Exposure Suite

- **File:** `services/course-service/phase2_4_3_video_url_exposure.test.ts`
- **Command:** `npx vitest run phase2_4_3_video_url_exposure.test.ts`
- **Result:** **PASS (`6 / 6` tests, `EXIT_P243=0`, duration `6.67s`)**

| # | Test Case | Status |
|---|---|---|
| 1 | `sanitizeLessonForStudentResponse strips videoUrl, homeworkVideoUrl, and activeMedia while preserving structured descriptors` | **PASS** |
| 2 | `MEDIUM-5 CLOSED on GET /api/courses (getCourses): student response never exposes Drive URLs, local paths, or activeMedia` (tested across `ONLINE_STUDENT`, `CENTER_STUDENT`, `STUDENT` for Drive, Local, and YouTube lessons on both `videoUrl` and `homeworkVideoUrl`) | **PASS** |
| 3 | `MEDIUM-5 CLOSED on GET /api/courses/:id (getCourseDetails): strips videoUrl, homeworkVideoUrl, and activeMedia while keeping hasActiveHls` | **PASS** |
| 4 | `MEDIUM-5 CLOSED on GET /api/courses/lessons (getLessons) and GET /api/courses/lessons/:id (getLessonDetails)` (including `SCHEDULED` state) | **PASS** |
| 5 | `Authorized Teacher and Primary Manager retain raw videoUrl and homeworkVideoUrl for course management` | **PASS** |
| 6 | `Students cannot bypass sanitization through staff-only endpoints (video-library, preview) and non-enrolled/unauthorized roles fail closed` (including `generateLessonVideoTicket` enrolled/unenrolled checks) | **PASS** |

## 2. Live HTTP Unauthenticated Access Probes (`127.0.0.1`)

Mounted real `courseRoutes` and `uploadRoutes` on an ephemeral `127.0.0.1` HTTP server (zero DB writes) and probed all 15 routes without authentication:

| Endpoint | HTTP Status | Response Body |
|---|---|---|
| `GET /api/courses` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/lessons` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/lessons/00000000-0000-0000-0000-000000000001` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/00000000-0000-0000-0000-000000000001` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/available` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/student/stats` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/video-library` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/lessons/00000000-0000-0000-0000-000000000001/preview` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/lessons/00000000-0000-0000-0000-000000000001/video-ticket` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/lessons/00000000-0000-0000-0000-000000000001/stream` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/lessons/00000000-0000-0000-0000-000000000001/hls/master.m3u8` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/center-homework` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/offline-exams/student/00000000-0000-0000-0000-000000000001` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/courses/uploads` | `401` | `{"message":"Authentication token required"}` |
| `GET /api/upload/00000000-0000-0000-0000-000000000001/status` | `401` | `{"message":"Authentication token required"}` |
