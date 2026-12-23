# Phase 2.4.1 — Lesson Authorization & Access Control Audit

- **Date:** 2026-12-17
- **Audited Path:** Frontend (`BrdUnifiedLecturePage` → `InPlatformVideoPlayer`) → `course.routes.ts` → `auth.middleware.ts` → `course.controller.ts` (`getLessonDetails`, `generateLessonVideoTicket`, `streamLessonVideo`, `streamLessonHls`, `updateVideoProgress`)

## 1. End-to-End Authorization Controls Verified

| Control | Location | Verdict |
|---|---|---|
| Dedicated `video-stream` ticket required on `/stream` and `/hls` (ordinary API JWT rejected with `401`) | `auth.middleware.ts:34-127`, `course.controller.ts:2217-2219, 2568-2570` | **PASS** |
| Ticket cryptographically bound to exact `lessonId` (`403` on mismatch) | `course.controller.ts:2220-2222, 2571-2573` | **PASS** |
| Both `GET` and `HEAD` `/lessons/:id/stream` protected identically | `course.routes.ts:48, 74-75` + live `HTTP 401` probes | **PASS** |
| Range requests cannot bypass authorization | Live `HTTP 401` probe with `Range: bytes=0-100` | **PASS** |
| Cross-institution tenant isolation enforced | `course.controller.ts:2175-2177, 2250-2252` | **PASS** |
| Course enrollment & teacher-scoped financial restriction enforced | `checkUserEnrollment()` at `course.controller.ts:2180-2183, 2255-2258` | **PASS** |
| Live FR-04 (unpublished), FR-05 (scheduled), FR-07 (prerequisite) enforced on BOTH ticket issuance and streaming | `evaluateLessonAccessForStudent()` at `course.controller.ts:2186-2194, 2261-2269` | **PASS** |
| Error responses do not leak protected lesson metadata | `401`/`403`/`404` return generic messages only | **PASS** |

## 2. Authorization & Isolation Gaps Identified
1. **`HIGH-1` (`course.controller.ts:2309-2329`):** Local media streaming bypasses `PRIVATE_UPLOAD_SUBDIRECTORIES` (`assessment-assets/`), symlink checks, and video extension allowlist, allowing a teacher to stream private assessment assets via a crafted lesson `videoUrl`.
2. **`MEDIUM-3` (`course.controller.ts:1790-1861`):** `updateVideoProgress` checks enrollment but does **not** check `lesson.deletedAt` or `evaluateLessonAccessForStudent()` (FR-04/FR-05/FR-07) and does not validate numeric bounds on `progress`/`lastTimestamp`. Enrolled students can mark hidden/scheduled/prerequisite-locked lessons as `COMPLETED`.
3. **`MEDIUM-5` (`course.controller.ts:891-954`):** `getLessonDetails` returns raw Google Drive URLs and internal upload paths to students when `accessState === 'AVAILABLE'`.
4. **`INFO-1` (`course.routes.ts:48, 73-75`):** `verifyToken` is applied both at router level (`router.use(verifyToken, ...)`) and again per route, executing Redis + DB auth checks twice per request.
5. **Minor Note (`course.controller.ts:2168, 2243`):** `generateLessonVideoTicket` and `streamLessonVideo` check `lesson.deletedAt` but do not select/check parent `course.deletedAt` (tracked alongside existing soft-delete hygiene).
