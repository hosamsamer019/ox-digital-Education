# Phase 2.4.2 — LOW Findings Status

All **3 / 3 LOW** findings from Phase 2.4.1 have been remediated and independently verified **CLOSED**.

| ID | Status | Evidence |
|---|---|---|
| `LOW-1` | **CLOSED** | `services/course-service/src/services/videoProvider.service.ts:28-90` and `apps/frontend/src/app/utils/videoProvider.ts:27-88` enforce `https:`, reject embedded credentials (`username`/`password`), reject explicit ports (`parsed.port`), reject `\`, `%xx`, `\0`, `:`, dotfiles, and trailing dot/space in local paths, and accept Drive `/file/u/\d+/d/<id>` URLs. Verified by both backend and frontend adversarial tests. |
| `LOW-2` | **CLOSED** | `apps/frontend/src/app/components/video/YouTubeOfficialEmbed.tsx:101-102, 136-144, 207-211` stores `onProgressSave` in `onProgressSaveRef` (removing it from `useEffect` deps) and mounts `YT.Player` in an imperative child `<div>` inside `hostRef.current` (cleared on teardown). |
| `LOW-3` | **CLOSED** | `googleDriveStream.service.ts:6, 54, 76, 94, 108, 131, 150-202` adds `inFlightTokenPromise` single-flight deduplication and pins `token_uri` to `OAUTH_TOKEN_URL`. `course.controller.ts:982, 1928, 2276, 2463-2570, 2620` switches disconnect cleanup to `res.on('close', () => { if (!res.writableEnded) ... })` and removes raw `error.message` from `500` responses. |
