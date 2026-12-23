# Phase 2.4.1 — Frontend & Player Audit

- **Date:** 2026-12-17
- **Audited Files:**
  - `apps/frontend/src/app/utils/videoProvider.ts`
  - `apps/frontend/src/app/components/video/YouTubeOfficialEmbed.tsx`
  - `apps/frontend/src/app/components/video/InPlatformVideoPlayer.tsx`
  - `apps/frontend/src/app/components/student-shared/BrdUnifiedLecturePage.tsx`
  - `apps/frontend/src/app/components/video/UnifiedVideoPlayer.tsx`
  - `apps/frontend/src/app/components/student-center/StudentCenterDashboard.tsx`
  - `apps/frontend/src/app/components/student-online/StudentOnlineDashboard.tsx`
  - `apps/frontend/src/app/components/teacher/TeacherBrdContentManagerPage.tsx`
- **Frontend Player Verdict:** **ACCEPTED WITH LIMITATIONS**

## Component-by-Component Assessment

### 1. `BrdUnifiedLecturePage.tsx`
- **Verified Strong:**
  - Enforces `PREREQUISITE_EXAM_REQUIRED`, `LESSON_HIDDEN`, and `SCHEDULED` lock states (`lines 33-46, 63-136`) without rendering players or leaking URLs.
  - Passes `lessonId={lesson.id}`, `sourceUrl`, and `variant` (`"explanation"` / `"homework"`) to `InPlatformVideoPlayer` (`lines 152-180`).
  - Resets `lesson` to `null` and `loading` to `true` on `lessonId` change (`lines 17-24`), causing clean unmount/remount of `InPlatformVideoPlayer` during route transitions.
  - Sanitizes `lesson.pdfUrl` with `sanitizeSafeUrl` (`line 189`).
- **Gaps:**
  - Does not pass `initialPositionSec` from `lesson.progress[0]?.lastTimestamp` (`INFO-1`).
  - Homework video player shares default `updateVideoProgress` persistence (`MEDIUM-1`).

### 2. `InPlatformVideoPlayer.tsx`
- **Verified Strong:**
  - Routes `youtube` → `YouTubeOfficialEmbed`, `google-drive`/`local` → authenticated `/api/courses/lessons/:id/stream?token=...`, and `invalid`/`unsupported` → Arabic error alert (`lines 57-60, 266-292`).
  - Zero Google Drive iframes and zero external redirect links (`<a>`).
  - Arabic RTL controls, play/pause, seek, volume/mute, speed (`0.5x–2x`), PiP, fullscreen, keyboard shortcuts, loading/buffering/error/retry states, and `aspect-video` responsive layout.
- **Gaps:**
  - **`MEDIUM-2`:** `fetchTicketAndStream` (`lines 85-116`) lacks a cancellation flag/request sequence counter and does not reset `currentTime`, `duration`, `isPlaying`, `buffering`, or `lastSavedRef.current` when `lessonId` or `variant` changes without unmounting.
  - **`MEDIUM-1`:** `persistProgress` (`lines 143-166`) updates explanation `VideoProgress` even when `variant === 'homework'`.

### 3. `YouTubeOfficialEmbed.tsx`
- **Verified Strong:**
  - Official `youtube-nocookie.com` embed via `https://www.youtube.com/iframe_api`.
  - Maps YouTube errors `2`, `5`, `100`, `101`, `150` to clear Arabic messages (`lines 20-26`).
  - Cleans up `intervalRef` and calls `playerRef.current.destroy()` on unmount (`lines 150-164`).
- **Gaps:**
  - **`HIGH-2`:** Retry button permanently hangs after initial `iframe_api` load failure because `<script id="youtube-iframe-api">` is not removed in `script.onerror` (`lines 38-54`).
  - **`LOW-2`:** `YT.Player` mutates React's `hostRef` node directly; `onProgressSave` in `useEffect` deps causes unnecessary iframe recreation.

### 4. Legacy Student & Teacher Flows (`MEDIUM-6`)
- Student routes `/student/center/videos/:videoId` and `/student/online/videos/:videoId` still mount `UnifiedVideoPlayer`, which falls back to `localStorage.getItem('token')` as `?token=` on non-401/403 ticket failure (`UnifiedVideoPlayer.tsx:216-218`), uses weak substring URL detection, renders a Vimeo iframe (`line 1415`), and omits `sanitizeSafeUrl` on `pdfUrl` (`line 1806`).
- Teacher preview modal (`TeacherBrdContentManagerPage.tsx:594-635`) still renders `drive.google.com/file/d/.../preview` iframes and external `<a target="_blank">` links.
