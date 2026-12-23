# Phase 2.4.3 — Remediation Details

## 1. Backend Remediation (`services/course-service/src/controllers/course.controller.ts`)

### Single Authoritative Student Lesson Sanitizer
Introduced exported helper `sanitizeLessonForStudentResponse(lesson: any)`:
- Classifies `lesson.videoUrl` and `lesson.homeworkVideoUrl` via `classifyVideoSource()`.
- Strips `activeMedia` via destructuring (`const { activeMedia: _omitActiveMedia, ...safeBase } = lesson`) so `canonicalSource` (`gdrive:<fileId>`) and `masterPlaylistKey` (`videos/.../master.m3u8`) can never leak to students.
- Emits structured descriptors:
  - `videoProvider`, `hasVideo`, `youtubeVideoId` (11-char ID only when `provider === 'youtube'`, else `null`)
  - `homeworkVideoProvider`, `hasHomeworkVideo`, `homeworkYoutubeVideoId` (11-char ID only when `provider === 'youtube'`, else `null`)
- Unconditionally sets `videoUrl: null` and `homeworkVideoUrl: null`.

### Unified Application Across All Student-Facing Response Paths
1. **`getCourses` (`GET /api/courses`):** Applied `sanitizeLessonForStudentResponse(evalRes.sanitizedLesson)` for all student callers (`ONLINE_STUDENT`, `CENTER_STUDENT`, `STUDENT`), preserving `progress` for `AVAILABLE` lessons and preserving full raw URLs for `TEACHER` and `PRIMARY_MANAGER`.
2. **`getLessons` (`GET /api/courses/lessons`):** Replaced inline sanitization with `sanitizeLessonForStudentResponse({ ...evalRes.sanitizedLesson, course: l.course })`.
3. **`getLessonDetails` (`GET /api/courses/lessons/:id`):** Applied `sanitizeLessonForStudentResponse(...)` across `SCHEDULED`, `PREREQUISITE_LOCKED`, and `AVAILABLE` student responses while leaving `isStaff` unchanged.
4. **`getCourseDetails` (`GET /api/courses/:id`):** Applied `sanitizeLessonForStudentResponse(...)` for both locked/scheduled and `AVAILABLE` student lessons — preserving `hasActiveHls` boolean while stripping `activeMedia` (`canonicalSource`, `masterPlaylistKey`), `videoUrl`, and `homeworkVideoUrl`.

## 2. Frontend Compatibility Updates (Student YouTube Thumbnails)

- `apps/frontend/src/app/components/student-center/LessonsPage.tsx`: Updated `ytId` to prefer `lesson.youtubeVideoId || extractYouTubeVideoId(lesson.videoUrl)`.
- `apps/frontend/src/app/components/student-center/VideosPage.tsx`: Updated thumbnail resolution to prefer `video.youtubeVideoId` (`https://img.youtube.com/vi/${video.youtubeVideoId}/mqdefault.jpg`) before falling back to `getVideoThumbnailUrl(video.videoUrl)`.
- `apps/frontend/src/app/components/student-online/VideosPage.tsx`: Same update for online student video listing.

## 3. Security Tests Added

- `services/course-service/phase2_4_3_video_url_exposure.test.ts` (6 comprehensive test cases covering `sanitizeLessonForStudentResponse`, `getCourses`, `getCourseDetails`, `getLessons`, `getLessonDetails`, Teacher/PM preservation, bypass prevention on `video-library`/`preview`/unauthorized roles, and `generateLessonVideoTicket` authorization).
