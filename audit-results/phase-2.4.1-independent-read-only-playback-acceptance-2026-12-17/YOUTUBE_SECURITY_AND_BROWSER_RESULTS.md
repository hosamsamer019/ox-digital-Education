# Phase 2.4.1 — YouTube Security & Real Browser Playback Results

- **Date:** 2026-12-17
- **Real YouTube Browser Playback Status:** **PASS (DEMONSTRATED IN REAL EDGE CHROMIUM)**
- **YouTube Component Security & Lifecycle Status:** **ACCEPTED WITH LIMITATIONS** (`HIGH-2`, `MEDIUM-1`, `MEDIUM-6`, `LOW-2`)

## 1. Real Browser Playback Verification (Zero DB Writes, Zero Source Edits)
- **Method:** Launched Microsoft Edge Chromium (`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`, headless) via local Puppeteer against the running production frontend (`http://127.0.0.1:5173/student/online/lecture/inmem-yt-audit-lesson`).
- **Isolation:** Intercepted `/api/courses/lessons/inmem-yt-audit-lesson` in-memory inside Puppeteer to supply the official Google/YouTube IFrame API demo video (`https://www.youtube.com/watch?v=M7lc1UVf-VE`). All YouTube / `youtube-nocookie.com` / `ytimg.com` / `googlevideo.com` requests went directly to the live internet. **Zero database records were created or modified.**
- **Execution Log:** `logs/youtube_real_browser.log` (`YT_BROWSER_EXIT=0`).

### Observed Live Browser Evidence
| Check | Actual Result | Status |
|---|---|---|
| Production `BrdUnifiedLecturePage` → `InPlatformVideoPlayer` → `YouTubeOfficialEmbed` mounted | `[data-testid="youtube-official-player"]` mounted cleanly | **PASS** |
| Official YouTube IFrame Player API loaded | `https://www.youtube.com/iframe_api` (`HTTP 200`), `window.YT.Player === "function"` | **PASS** |
| Privacy-enhanced official embed rendered | `https://www.youtube-nocookie.com/embed/M7lc1UVf-VE?rel=0&modestbranding=1&playsinline=1&origin=http%3A%2F%2F127.0.0.1%3A5173&enablejsapi=1&...` (`HTTP 200`, `stillLoading: false`, `hasErrorState: false`) | **PASS** |
| Real playback initiated inside embedded player | Clicking center of iframe triggered `youtubei/v1/player` (`HTTP 200`) and real video stream `rr5---sn-uxaxjvhxbt2u-5aty.googlevideo.com/videoplayback?...&c=WEB_EMBEDDED_PLAYER...` (`HTTP 200`) | **PASS** |
| Zero external redirect / stayed on lesson page | `postClickUrl === "http://127.0.0.1:5173/student/online/lecture/inmem-yt-audit-lesson"`, `redirectedOffPlatform: false` | **PASS** |
| Browser console / page / network errors | `consoleMsgs: []`, `pageErrors: []`, `failedRequests: []` | **PASS** |
| Backend rejects YouTube proxying | `course.controller.ts:2451-2456` returns `400 YOUTUBE_REQUIRES_OFFICIAL_EMBED` | **PASS** |

## 2. YouTube Security & Lifecycle Findings
- **`HIGH-2` (Blocks Full Player Acceptance):** `YouTubeOfficialEmbed.tsx:30-57, 194-202` — if `https://www.youtube.com/iframe_api` fails on initial load, `script.onerror` resets `ytApiPromise = null` but leaves the failed `<script id="youtube-iframe-api">` in `document.head`. Clicking the Retry button finds `existing` truthy and returns a Promise that never resolves or rejects, hanging permanently on the loading spinner.
- **`MEDIUM-1`:** `YouTubeOfficialEmbed.tsx:78-96` calls `courseService.updateVideoProgress(lessonId, ...)` even when mounted for `variant="homework"`, overwriting explanation video progress.
- **`MEDIUM-6`:** Legacy student route `/videos/:videoId` (`UnifiedVideoPlayer.tsx`) still embeds `youtube.com` instead of `youtube-nocookie.com` and uses weak substring URL matching.
- **`LOW-2`:** `new window.YT.Player(hostRef.current, ...)` replaces React's own `hostRef` DOM node directly, and `onProgressSave` in `useEffect` dependencies (`line 165`) causes full iframe teardown/recreation whenever a parent passes an inline callback.
- **CSP Compatibility (`INFO-1`):** No frontend CSP header currently blocks `youtube.com/iframe_api` or `youtube-nocookie.com`. When a frontend CSP is introduced, allow `script-src https://www.youtube.com https://s.ytimg.com` and `frame-src https://www.youtube-nocookie.com`.
- **Mandatory Provider Controls:** YouTube's official embed retains mandatory YouTube branding/controls per YouTube Terms of Service; no bypass is attempted.
