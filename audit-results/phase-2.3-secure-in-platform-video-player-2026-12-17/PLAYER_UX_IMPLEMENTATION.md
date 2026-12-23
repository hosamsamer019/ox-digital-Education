# Phase 2.3 — Player UX Implementation

**Date:** 2026-12-17  
**Created / Modified Frontend Files:**
- `apps/frontend/src/app/components/video/InPlatformVideoPlayer.tsx` (NEW)
- `apps/frontend/src/app/components/student-shared/BrdUnifiedLecturePage.tsx` (MODIFIED)

---

## Modern In-Platform HTML5 Video Player (`InPlatformVideoPlayer.tsx`)

- **Native `<video>` Only:** Fetches a short-lived lesson-scoped ticket (`GET /api/courses/lessons/:lessonId/video-ticket`) and streams exclusively from `/api/courses/lessons/:lessonId/stream?token=...(&variant=homework)`. Zero iframes, zero `drive.google.com` URLs, zero external-watch links.
- **Full Modern Control Set:**
  - Play / Pause (button, center overlay, click-on-video, `Space`/`K` keyboard shortcut)
  - Seek bar (`<input type="range">`) with current time & duration (`MM:SS` / `HH:MM:SS`), click/drag seeking, `ArrowLeft`/`ArrowRight` ±5s
  - Volume slider & Mute toggle (`M` shortcut)
  - Playback speed menu: `0.5x`, `0.75x`, `1x`, `1.25x`, `1.5x`, `1.75x`, `2x`
  - Fullscreen toggle (`F` shortcut)
  - Picture-in-Picture toggle (shown only when `document.pictureInPictureEnabled`)
  - Auto-hiding control bar on playback, visible loading & buffering spinners, clear Arabic error overlay with working Retry button (preserving the lesson page & navigation)
  - **Honest controls only:** No fake quality selector and no fake captions button (renders `<track kind="subtitles">` only when real `subtitleTracks` are supplied).
- **Playback Continuity:** Saves progress at 10s intervals + on pause/ended via `courseService.updateVideoProgress` (`lastTimestamp`), restores `initialPositionSec` on `loadedmetadata`, and marks `watched` only at `>= 90%`.
- **`BrdUnifiedLecturePage.tsx`:** Removed `toEmbedUrl`, removed both `<iframe>` elements, and removed both `<a target="_blank">` external video links; both Explanation Video and Homework Solution Video now render `<InPlatformVideoPlayer />`.
