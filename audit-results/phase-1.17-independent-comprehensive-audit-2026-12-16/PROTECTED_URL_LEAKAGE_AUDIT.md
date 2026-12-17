# Phase 1.17 — Protected URL Leakage Audit

**Overall Verdict:** **FAIL** — Phase 1.15 and Phase 1.16 claims of "zero protected URL leakage" are **FALSE** when all course-service exposure paths are audited.

## Exposure Path Audit Matrix

| # | Exposure Path | Hidden Lesson (FR-04) | Scheduled Before Release (FR-05) | Prerequisite-Locked (FR-07) | Unauthorized Role (`PARENT`/`ACCOUNTANT`/non-PM `ADMIN`) | Status |
|---|---|---|---|---|---|---|
| 1 | `GET /api/courses/lessons/:id/unified` (`brdEducation.controller.ts`) | Blocked (`403`, no URLs) | Blocked (`200 SCHEDULED`, no URLs) | Blocked (`200 PREREQUISITE_EXAM_REQUIRED`, no URLs) | Blocked (`403` / not enrolled) | **PASS** |
| 2 | `GET /api/courses/video-library` (`brdEducation.controller.ts`) | Teacher/PM only | Teacher/PM only | Teacher/PM only | Blocked (`403`) | **PASS** |
| 3 | `GET /api/courses/lessons/:id/preview` (`brdEducation.controller.ts`) | Teacher/PM only | Teacher/PM only | Teacher/PM only | Blocked (`403`) | **PASS** |
| 4 | **`GET /api/courses`** (`course.controller.ts:133-225`) | **LEAKS `videoUrl`, `pdfUrl`** | **LEAKS `videoUrl`, `pdfUrl`** | **LEAKS `videoUrl`, `pdfUrl`** | **LEAKS ALL INSTITUTION URLS** (`else` branch) | **FAIL (CRITICAL-01)** |
| 5 | **`GET /api/courses/lessons`** (`course.controller.ts:648-714`) | **LEAKS `videoUrl`, `pdfUrl`** | **LEAKS `videoUrl`, `pdfUrl`** | **LEAKS `videoUrl`, `pdfUrl`** | **LEAKS ALL INSTITUTION URLS** (`else` branch) | **FAIL (CRITICAL-02)** |
| 6 | **`GET /api/courses/:id`** (`course.controller.ts:792-893`) | Protected for `ONLINE_STUDENT`/`CENTER_STUDENT` | Protected for `ONLINE_STUDENT`/`CENTER_STUDENT` | Protected for `ONLINE_STUDENT`/`CENTER_STUDENT` | **LEAKS ALL URLS + ALL STUDENTS' `progress`** (`PARENT`/`ACCOUNTANT`/non-PM `ADMIN`) | **FAIL (HIGH-01)** |
| 7 | **`GET /api/courses/lessons/:id/video-ticket`**, **`/stream`**, **`/hls/*`** (`course.controller.ts:1920-2349`) | **BYPASSED** (mints ticket & redirects/streams `videoUrl`) | **BYPASSED** (mints ticket & redirects/streams `videoUrl`) | **BYPASSED** (mints ticket & redirects/streams `videoUrl`) | Requires enrollment | **FAIL (CRITICAL-03)** |
| 8 | **Socket.IO & Notifications (`createLesson`, `course.controller.ts:1253-1266`)** | Socket suppressed, **Push notification LEAKS title/existence** | **Push notification LEAKS prematurely** | N/A | Enrolled students | **FAIL (HIGH-06)** |
| 9 | **`GET /api/courses/students/:id/analytics/video`** (`course.controller.ts:613-646`) | **LEAKS `videoUrl` cross-tenant** | **LEAKS `videoUrl` cross-tenant** | **LEAKS `videoUrl` cross-tenant** | No tenant/owner check | **FAIL (HIGH-05)** |
| 10 | Frontend React State / DOM (`BrdUnifiedLecturePage.tsx`) | No URLs in DOM when API omits them | No URLs in DOM when API omits them | No URLs in DOM when API omits them | Route-guarded | **PASS (dependent on API)** |

## Root Cause
Phase 1.15 integrated `evaluateLessonAccessForStudent` into `getUnifiedLesson`, `getLessonDetails`, and the `isStudent` branch of `getCourseDetails`, but missed the older list/streaming endpoints (`getCourses`, `getLessons`, `generateLessonVideoTicket`, `streamLessonVideo`, `streamLessonHls`) and left non-student roles falling into an unrestricted institution `else` branch.
