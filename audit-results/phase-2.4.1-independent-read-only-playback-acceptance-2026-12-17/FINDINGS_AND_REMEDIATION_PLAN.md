# Phase 2.4.1 — Findings & Prioritized Remediation Plan

- **Date:** 2026-12-17
- **Summary by Severity:** **0 CRITICAL** | **3 HIGH** | **6 MEDIUM** | **3 LOW** | **1 INFORMATIONAL**
- **Note:** This is a read-only audit. **No fixes were applied.**

---

## HIGH Findings (Block Acceptance)

### `HIGH-1` — Local Media Stream Bypasses Private `assessment-assets/` Isolation, Symlink Check, and Video Extension Allowlist
- **Affected Files:** `services/course-service/src/controllers/course.controller.ts:2309-2329`, `services/course-service/src/services/videoProvider.service.ts:28-40`
- **Root Cause:** `streamLessonVideo`'s `local` branch checks only `resolvedFile.startsWith(uploadsRoot + path.sep)` and `fs.existsSync()`, omitting `PRIVATE_UPLOAD_SUBDIRECTORIES` (`assessment-assets/`), `fs.realpathSync`, and a video-only extension allowlist (unknown extensions default to `video/mp4`).
- **Reproduction:** Set a lesson's `videoUrl` to `/uploads/assessment-assets/<uuid>.png`, mint a video ticket, and call `GET /api/courses/lessons/:id/stream?token=...`.
- **Impact:** Regresses Phase 1.8 SEC-05 private assessment-asset isolation and enables cross-tenant read of arbitrary known files under `uploads/`.
- **Recommended Remediation:** Reuse `parseSafeUploadSegments`, `isPathWithin`, `PRIVATE_UPLOAD_SUBDIRECTORIES`, and `fs.realpathSync` from `staticUploads.middleware.ts`, restrict local lesson videos to `uploads/videos/`, and reject any non-video extension.
- **Blocks Acceptance:** **YES**

### `HIGH-2` — `YouTubeOfficialEmbed` Retry Button Permanently Hangs After Initial IFrame API Load Failure
- **Affected Files:** `apps/frontend/src/app/components/video/YouTubeOfficialEmbed.tsx:30-57, 194-202`
- **Root Cause:** On `script.onerror`, `ytApiPromise` is reset to `null` but `<script id="youtube-iframe-api">` remains in `document.head`. Clicking Retry sees `existing` truthy, skips creating a new `<script>`, and awaits a Promise that never settles.
- **Reproduction:** Block `https://www.youtube.com/iframe_api`, open a YouTube lesson until the error state appears, unblock the network, and click "إعادة المحاولة".
- **Impact:** Student is permanently stuck on the loading spinner until a full page reload.
- **Recommended Remediation:** Call `script.remove()` inside `script.onerror`, add a 15s load timeout that cleans up and rejects, and replace any previously failed script element on retry.
- **Blocks Acceptance:** **YES**

### `HIGH-3` — `streamLessonVideo` Reflects Unvalidated Google Drive `Content-Type` on Same-Origin Endpoint
- **Affected Files:** `services/course-service/src/services/googleDriveStream.service.ts:214, 275`, `services/course-service/src/controllers/course.controller.ts:2391, 2419`
- **Root Cause:** Upstream Drive `mimeType`/`content-type` is copied directly to `res.setHeader('Content-Type', ...)` without a video MIME allowlist.
- **Reproduction:** Attach a Drive file with MIME `text/html` or `image/svg+xml` as `videoUrl` and request `/api/courses/lessons/:id/stream?token=...`.
- **Impact:** Same-origin active-content / MIME confusion vulnerability.
- **Recommended Remediation:** Enforce a strict video MIME allowlist (`video/mp4`, `video/webm`, `video/ogg`, `video/quicktime`, `video/x-matroska`, `video/mp2t`; map `application/octet-stream` to `video/mp4`), reject non-video files with `415`, and add `Content-Security-Policy: default-src 'none'; sandbox` on `/stream`.
- **Blocks Acceptance:** **YES**

---

## MEDIUM Findings

### `MEDIUM-1` — Homework-Solution Video Overwrites Explanation Video Progress
- **Affected Files:** `BrdUnifiedLecturePage.tsx:152-180`, `InPlatformVideoPlayer.tsx:143-166, 266-276`, `YouTubeOfficialEmbed.tsx:78-96`
- **Root Cause:** Both explanation and homework players call `courseService.updateVideoProgress(lessonId, ...)` unconditionally.
- **Impact:** Watching the homework video corrupts explanation `lastTimestamp`/`progress` or prematurely marks the lesson `COMPLETED`.
- **Remediation:** Only persist default lesson completion progress when `variant === 'explanation'` (or add separate homework progress tracking).
- **Blocks Acceptance:** No (recommended in next remediation batch).

### `MEDIUM-2` — `InPlatformVideoPlayer` Async Ticket Fetch Race & Stale State on Prop Change
- **Affected Files:** `apps/frontend/src/app/components/video/InPlatformVideoPlayer.tsx:65-116`
- **Root Cause:** `fetchTicketAndStream` lacks a cancellation guard / request sequence ID and does not reset playback state (`currentTime`, `duration`, `isPlaying`, `buffering`, `lastSavedRef.current`) when `lessonId` or `variant` changes.
- **Impact:** Stale ticket response can overwrite `streamUrl` after rapid lesson/variant switches.
- **Remediation:** Add an incrementing `requestIdRef` / `cancelled` flag and reset playback state in `useEffect` on `[lessonId, variant]`.
- **Blocks Acceptance:** No.

### `MEDIUM-3` — `updateVideoProgress` Missing FR-04/FR-05/FR-07 Live Access Enforcement & Numeric Bounds
- **Affected Files:** `services/course-service/src/controllers/course.controller.ts:1790-1861`
- **Root Cause:** Does not check `lesson.deletedAt`, does not call `evaluateLessonAccessForStudent()`, and does not bound `progress` (`0..100`) or `lastTimestamp` (`>= 0`).
- **Impact:** Enrolled students can mark hidden/scheduled/prerequisite-locked lessons as `COMPLETED`.
- **Remediation:** Enforce `lesson.deletedAt` (`404`), `evaluateLessonAccessForStudent()` (`403` for non-staff), and Zod numeric bounds.
- **Blocks Acceptance:** No.

### `MEDIUM-4` — Unbounded Drive Range Forwarding, Double Drive Metadata Call Per Chunk, and `bytes=-` / `416` Edge Cases
- **Affected Files:** `course.controller.ts:2390-2446`, `googleDriveStream.service.ts:247-252`
- **Root Cause:** Open-ended `Range: bytes=0-` expands to full file size; `fetchDriveFileMetadata()` runs on every chunk with no cache; `bytes=-` accepted when `meta.size === 0`; upstream `416` drops `Content-Range`.
- **Impact:** High Drive API quota usage, slow seeks, and potential Nginx `proxy_read_timeout 300s` on large videos.
- **Remediation:** Cap open-ended Drive chunks (2–5 MB), add short-TTL metadata cache (5 min), reject `bytes=-`, and emit `Content-Range` on `416`.
- **Blocks Acceptance:** No.

### `MEDIUM-5` — `getLessonDetails` Exposes Raw Google Drive URLs & Internal Upload Paths to Students
- **Affected Files:** `services/course-service/src/controllers/course.controller.ts:891-954`
- **Root Cause:** Returns raw `videoUrl` / `homeworkVideoUrl` to students when `accessState === 'AVAILABLE'`.
- **Impact:** Exposes raw Drive file IDs/URLs (risking direct download if a Drive file is ever mis-shared).
- **Remediation:** Return structured provider descriptors (`videoProvider`, `youtubeVideoId`, `hasVideo`) to student roles instead of raw Drive/local URLs.
- **Blocks Acceptance:** No.

### `MEDIUM-6` — Legacy `/videos/:videoId` (`UnifiedVideoPlayer`) JWT Query Fallback & Teacher Preview Modal Drive Iframe
- **Affected Files:** `UnifiedVideoPlayer.tsx:108-129, 216-218, 1414-1422, 1806`, `StudentCenterDashboard.tsx:73`, `StudentOnlineDashboard.tsx:71`, `TeacherBrdContentManagerPage.tsx:594-635`
- **Root Cause:** Legacy student `/videos/:videoId` route still uses `UnifiedVideoPlayer` (falls back to `localStorage.getItem('token')` in `?token=`, uses `youtube.com` + Vimeo iframe + unsanitized `pdfUrl`); teacher preview modal still uses Drive `/preview` iframe.
- **Impact:** Long-lived API JWT leakage into query strings on error; inconsistent player security across routes.
- **Remediation:** Migrate `/videos/:videoId` and teacher preview modal to `InPlatformVideoPlayer` and remove the JWT query fallback.
- **Blocks Acceptance:** No.

---

## LOW & INFORMATIONAL Findings

- **`LOW-1` (`videoProvider.service.ts:28-101`, `apps/frontend/src/app/utils/videoProvider.ts:27-98`):** Reject `parsed.username`, `parsed.password`, `parsed.port`, `http:`, and `\` in local paths; support `/file/u/\d+/d/<id>` Drive URLs.
- **`LOW-2` (`YouTubeOfficialEmbed.tsx:101, 156-165, 174`):** Mount `YT.Player` into an imperative child `<div>` inside `hostRef.current` instead of letting YouTube replace React's ref node; store `onProgressSave` in a `useRef` to prevent effect churn.
- **`LOW-3` (`googleDriveStream.service.ts:30, 45, 63, 113-161`, `course.controller.ts:1859, 2386, 2470`):** Add single-flight token refresh deduplication; pin `token_uri` to `https://oauth2.googleapis.com/token`; replace `req.on('close')` with `res.on('close', () => { if (!res.writableEnded) ... })`; stop returning raw `error.message` in `500` responses.
- **`INFO-1`:** Remove redundant per-route `verifyToken` in `course.routes.ts:73-75` (already applied by `router.use`), remove dead Drive scraping helpers (`course.controller.ts:1998-2144`), pass `initialPositionSec` in `BrdUnifiedLecturePage.tsx`, and document future CSP directives for `youtube.com` / `youtube-nocookie.com`.
