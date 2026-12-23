# Phase 2.4.2 — Video Authorization & Security Tests

- **Date:** 2026-12-17
- **Live Server Verification (`http://127.0.0.1:4004`):**
  - `GET /health` → **`HTTP 200 OK`** (`{"status":"OK","service":"Course Service"}`)
  - Unauthenticated `GET /api/courses/lessons/fake-id/stream` → **`HTTP 401`**
  - Unauthenticated `HEAD /api/courses/lessons/fake-id/stream` → **`HTTP 401`**
  - Unauthenticated `GET /api/courses/lessons/fake-id/stream` with `Range: bytes=0-100` → **`HTTP 401`**
  - Unauthenticated `GET /api/courses/lessons/fake-id/video-ticket` → **`HTTP 401`**

## Authorization & Security Test Coverage Matrix

| Control | Verified By | Result |
|---|---|---|
| Unauthenticated `GET`, `HEAD`, `Range`, and `/video-ticket` rejected | Live HTTP probes (`127.0.0.1:4004`) + `phase2_3_video_streaming.test.ts` | **PASS (`401`)** |
| Ordinary API JWT rejected on `/stream` (requires `purpose: 'video-stream'`) | `phase2_3_video_streaming.test.ts` | **PASS (`401`)** |
| Lesson ID substitution (`ticket.lessonId !== req.params.id`) rejected | `phase2_3_video_streaming.test.ts` | **PASS (`403`)** |
| Unenrolled / cross-institution / unpublished / scheduled / prerequisite-locked access rejected on ticket, stream, AND `updateVideoProgress` | `phase2_3_video_streaming.test.ts`, `brd_fr01_fr09_acceptance.test.ts`, `phase2_4_2_security_remediation.test.ts` | **PASS (`403`)** |
| Private `assessment-assets/` local path blocked on `/stream` (zero path disclosure) | `phase2_4_2_security_remediation.test.ts` (`HIGH-1`) | **PASS (`404`)** |
| Non-video local extension (`.html`) and Drive MIME (`text/html`, `image/svg+xml`) rejected | `phase2_4_2_security_remediation.test.ts` (`HIGH-1`, `HIGH-3`) | **PASS (`415`)** |
| Raw Google Drive URL stripped from student `getLessonDetails`, `getLessons`, `getCourseDetails` | `phase2_4_2_security_remediation.test.ts` (`MEDIUM-5`) + independent code audit | **PASS** *(residual note on `getCourses`)* |
| Fail-closed `503 DRIVE_API_NOT_CONFIGURED` when Drive credentials missing | `phase2_4_drive_and_classifier.test.ts` | **PASS (`503`)** |
| No new privileges granted to Accountant or any other role | Independent code audit (`course.routes.ts`, `course.controller.ts`) | **PASS** |
