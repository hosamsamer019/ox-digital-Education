# Phase 2.4.3 — Independent Adversarial Security Audit

- **Auditor:** Independent Read-Only Research Subagent (`583cdfcf-6245-4944-994f-6dea5cc2b5b7`)
- **Date:** 2026-12-23
- **Scope:** Adversarial static code-path review of all 19 student-facing and related endpoints across `services/course-service`, `services/analytics-service`, `services/user-service`, and student frontend components.
- **`MEDIUM-5` Final Verdict:** **`CLOSED`**
- **New Critical Findings:** **`0`**
- **New High Findings:** **`0`**

---

## 1. Per-Endpoint Adversarial Classification Table

| # | Endpoint | Controller | Classification | Exact File:Line Evidence | Adversarial Notes |
|---|---|---|---|---|---|
| 1 | `GET /api/courses` | `getCourses` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:181-214`, `292-307`, `155-171` | Explicit role allowlist blocks `PARENT`/`ACCOUNTANT`/non-PM `ADMIN` (`403`). Every embedded student lesson runs through `evaluateLessonAccessForStudent` + `sanitizeLessonForStudentResponse`, stripping `activeMedia` and nulling `videoUrl` & `homeworkVideoUrl`. |
| 2 | `GET /api/courses/:id` | `getCourseDetails` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:1006-1015`, `1099-1113`, `1139-1141` | Explicit allowlist (`isStudent \|\| isStaff`) blocks unauthorized roles (`403`). Student lessons pass through `evaluateLessonAccessForStudent` + `sanitizeLessonForStudentResponse` for both locked and `AVAILABLE` states; `HIDDEN` lessons filtered out. |
| 3 | `GET /api/courses/lessons` | `getLessons` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:809-848`, `854-872`, `877-889` | Explicit role allowlist blocks unauthorized roles. Student queries enforce `isPublished: true`, omit `activeMedia`, and run through `evaluateLessonAccessForStudent` + `sanitizeLessonForStudentResponse`. |
| 4 | `GET /api/courses/lessons/:id` | `getLessonDetails` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:917-925`, `955-984`, `992-994` | Explicit allowlist + tenant isolation + enrollment + `evaluateLessonAccessForStudent` (`HIDDEN` → `403`, `SCHEDULED`/`PREREQUISITE_LOCKED`/`AVAILABLE` → `sanitizeLessonForStudentResponse`). |
| 5 | `GET /api/courses/available` | `getAvailableCourses` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:360-363`, `425-444` | Student roles only; selects `teacher: { id, name }` and `_count.lessons`; no `lessons` array or URLs. |
| 6 | `GET /api/courses/student/stats` | `getStudentCourseStats` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:1177-1198`, `1219-1224` | Student roles only; selects `lesson.id` and `progress`; returns aggregate counts only. |
| 7 | `GET /api/courses/video-library` | `getCategorizedVideoLibrary` (`brdEducation.controller.ts`) | **CLOSED** | `course.routes.ts:57`, `auth.middleware.ts:263-278`, `brdEducation.controller.ts:50-58`, `332-335` | Double-guarded by `checkRole(['teacher', 'admin'])` (canonical PM enforced) and `isAuthorizedStaff(req)`. Students and unauthorized roles receive `403`. |
| 8 | `GET /api/courses/lessons/:id/preview` | `previewLessonVideo` (`brdEducation.controller.ts`) | **CLOSED** | `course.routes.ts:59`, `brdEducation.controller.ts:427-440` | Double-guarded by `checkRole(['teacher', 'admin'])` + `isAuthorizedStaff(req)` + teacher course ownership. All non-staff receive `403`. |
| 9 | `GET /api/courses/lessons/:id/video-ticket` | `generateLessonVideoTicket` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:2235-2298`, `videoToken.service.ts:56-67` | Enforces tenant isolation, enrollment, and `evaluateLessonAccessForStudent`. JWT contains no URLs, Drive IDs, or storage keys. |
| 10 | `GET/HEAD /api/courses/lessons/:id/stream` | `streamLessonVideo` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:2300-2643`, `googleDriveStream.service.ts:205-300` | Requires lesson-scoped `video-stream` ticket, enrollment, and live `evaluateLessonAccessForStudent`. Proxies local/Drive server-side; never redirects or reflects raw URLs/paths. |
| 11 | `GET /api/courses/lessons/:id/hls/*` | `streamLessonHls` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:2732-2971` | Requires lesson-scoped `video-stream` ticket, enrollment, and live `evaluateLessonAccessForStudent`. Strict path traversal and prefix boundary checks; never exposes `masterKey`/`canonicalSource`. |
| 12 | `GET /api/courses/center-homework` | `listCenterHomework` (`brdEducation.controller.ts`) | **CLOSED** | `brdEducation.controller.ts:553-599` | Explicit `lesson` projection `{ id, title, order, courseId }` only. |
| 13 | `GET /api/courses/offline-exams/student/:studentId` | `getStudentOfflineRecords` (`brdEducation.controller.ts`) | **CLOSED** | `brdEducation.controller.ts:822-863` | Explicit `lesson` projection `{ id, title, order, courseId }` only. |
| 14 | `POST /api/courses/lessons/:id/progress` | `updateVideoProgress` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:1836-1950` | Returns `videoProgress` record only without `lesson` relation. |
| 15 | `POST /api/courses/lessons/:id/events` | `postLessonEvents` (`course.controller.ts`) | **CLOSED** | `course.controller.ts:539-664` | Returns `{ message, progress }` without `lesson` relation. |
| 16 | `GET /api/courses/uploads` | `getUploads` (`course.controller.ts`) | **CLOSED** | `course.routes.ts:79`, `auth.middleware.ts:263-278`, `course.controller.ts:2059-2085` | Mounted before `/:id` catch-all with `checkRole(['teacher', 'admin'])`; students receive `403`. |
| 17 | `GET /api/upload/:id/status` | `getUploadStatus` (`upload.controller.ts`) | **CLOSED** | `course-service/src/index.ts:53`, `upload.routes.ts:17-19`, `upload.controller.ts:177-190` | Strict `upload.userId !== userId` check blocks students from reading any teacher/PM `storagePath`; only `TEACHER`/canonical PM can create uploads. |
| 18 | Student Analytics (`overview`, `charts`, `recent`, `report/:studentId`) | `analytics.controller.ts` | **CLOSED** | `analytics.controller.ts:490-718` | `getStudentReport` projects `lesson: { id, title, courseId, course: { id, title } }` only; no video URLs. |
| 19 | `GET /api/users/risks` | `getRisks` (`user.controller.ts`) | **CLOSED** | `user.controller.ts:9-92` | Restricted to `isPrimaryManager \|\| TEACHER` AND projects `lessons: { id, title, progress }` only. |

---

## 2. Residual Low / Informational Observations (Non-Blocking)

1. **`LOW-1`:** Same-institution non-owner `TEACHER` calling `GET /api/courses/:id` on another teacher's `PUBLISHED` course receives staff fields (`course.controller.ts:1073, 1139`). Not exploitable by students or unauthorized roles.
2. **`LOW-2`:** Adding `checkRole(['TEACHER', 'ADMIN'])` to `GET /api/upload/:id/status` and `POST /api/upload/:id/complete` (`upload.routes.ts:18-19`) would eliminate the `404` vs `403` upload-ID existence oracle.
3. **`INFO-1`:** `activeMediaId` (opaque UUID, non-secret) remains in sanitized student lessons.
4. **`INFO-2`:** Direct R2 HLS keys in `videoUrl` classify as `provider: 'invalid'` (non-leaking; `hasActiveHls` handled separately).
5. **`INFO-3`:** Pre-existing `postLessonEvents` lacks `evaluateLessonAccessForStudent` gating (no video URL exposure).
