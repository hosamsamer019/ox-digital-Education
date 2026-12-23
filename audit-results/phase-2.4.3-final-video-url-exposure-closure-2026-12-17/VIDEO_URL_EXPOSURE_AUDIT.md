# Phase 2.4.3 — Video URL Exposure Audit

## 1. Pre-Remediation Findings (Phase 2.4.2 Residual + Phase 2.4.3 Discovery)

1. **`GET /api/courses` (`getCourses`) — Residual `MEDIUM-5`:**
   - Embedded `lessons` selected `videoUrl`, `homeworkVideoUrl`, and `activeMedia: { status, canonicalSource, masterPlaylistKey }`.
   - For students (`ONLINE_STUDENT`, `CENTER_STUDENT`, `STUDENT`), `getCourses` returned `evaluateLessonAccessForStudent(l, requesterId).sanitizedLesson` directly. For `AVAILABLE` lessons, this retained raw `videoUrl`, raw `homeworkVideoUrl`, and `activeMedia.canonicalSource` (`gdrive:<fileId>`) + `activeMedia.masterPlaylistKey` (`videos/.../master.m3u8`).
2. **`GET /api/courses/:id` (`getCourseDetails`) — Secondary `activeMedia` Leak Discovered in Phase 2.4.3:**
   - Although Phase 2.4.2 nulled `baseMapped.videoUrl` and `baseMapped.homeworkVideoUrl` for students, `baseMapped` spread `...lesson`, which still carried `activeMedia: { status, canonicalSource, masterPlaylistKey }` when HLS `ProcessedMedia` existed.
3. **Frontend Student Listing Thumbnail Compatibility:**
   - `apps/frontend/src/app/components/student-center/LessonsPage.tsx`, `student-center/VideosPage.tsx`, and `student-online/VideosPage.tsx` derived YouTube thumbnails from `lesson.videoUrl` / `video.videoUrl` (which is now `null` for students).

## 2. Post-Remediation Verification Matrix (Both `videoUrl` & `homeworkVideoUrl`)

| Endpoint | Role | Raw `videoUrl` | Raw `homeworkVideoUrl` | `activeMedia` (`canonicalSource` / `masterPlaylistKey`) | Structured Descriptors (`videoProvider`, `hasVideo`, `youtubeVideoId`, `homework*`) |
|---|---|---|---|---|---|
| `GET /api/courses` | Student (`AVAILABLE`) | `null` | `null` | Stripped (`undefined`) | Present & accurate |
| `GET /api/courses` | Student (`SCHEDULED`/`LOCKED`) | `null` | `null` | Stripped (`undefined`) | `empty` / `false` / `null` |
| `GET /api/courses` | Teacher / Primary Manager | Preserved | Preserved | Preserved | Unchanged |
| `GET /api/courses/:id` | Student (`AVAILABLE`) | `null` | `null` | Stripped (`undefined`) | Present + `hasActiveHls` boolean |
| `GET /api/courses/:id` | Student (`SCHEDULED`/`LOCKED`) | `null` | `null` | Stripped (`undefined`) | `empty` / `false` / `null` |
| `GET /api/courses/:id` | Teacher / Primary Manager | Preserved | Preserved | Preserved | Unchanged |
| `GET /api/courses/lessons` | Student | `null` | `null` | Stripped (`undefined`) | Present & accurate |
| `GET /api/courses/lessons/:id` | Student (`AVAILABLE`/`SCHEDULED`/`LOCKED`) | `null` | `null` | Stripped (`undefined`) | Present (`empty` when locked/scheduled) |
| `GET /api/courses/video-library` | Student | `403 Forbidden` | `403 Forbidden` | `403 Forbidden` | Blocked |
| `GET /api/courses/lessons/:id/preview` | Student | `403 Forbidden` | `403 Forbidden` | `403 Forbidden` | Blocked |

## 3. Live Unauthenticated Access Probes (`127.0.0.1`)

All 15 mounted `course-service` and `upload` routes were probed live over HTTP on `127.0.0.1` without credentials:
- Every endpoint returned **`HTTP 401 {"message":"Authentication token required"}`** with zero URL, file ID, or path disclosure.
