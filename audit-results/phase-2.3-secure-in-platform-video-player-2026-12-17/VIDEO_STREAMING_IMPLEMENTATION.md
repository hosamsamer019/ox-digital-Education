# Phase 2.3 — Video Streaming Implementation

**Date:** 2026-12-17  
**Modified Backend Files:**
- `services/course-service/src/routes/course.routes.ts`
- `services/course-service/src/controllers/course.controller.ts`

---

## Implemented Capabilities (`GET` & `HEAD /api/courses/lessons/:id/stream`)

1. **`HEAD` + `GET` Route Support:** Added `router.head('/lessons/:id/stream', verifyToken, streamLessonVideo)` alongside `router.get('/lessons/:id/stream', ...)`.
2. **Dual Variant Support:** Supports `?variant=explanation` (default `lesson.videoUrl`) and `?variant=homework` (`lesson.homeworkVideoUrl`) under the exact same lesson authorization & ticket checks.
3. **Strict Byte-Range Streaming for Platform-Hosted Local Media (`/uploads/...`, `uploads/...`, `local:...`):**
   - Canonical containment check inside `uploads/` (blocks `..`, null bytes, absolute paths with `400`).
   - `HEAD` returns `200 OK` with `Content-Length`, `Content-Type`, `Accept-Ranges: bytes`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.
   - Full `GET` streams via `fs.createReadStream` (`200 OK`) — never loads entire files into memory.
   - Byte-range `GET` validates `Range` header via `parseByteRange`: returns `206 Partial Content` with exact `Content-Range: bytes start-end/size` and `Content-Length`, or **`416 Range Not Satisfiable`** with `Content-Range: bytes */size` on malformed/out-of-bounds ranges.
   - Destroys read streams immediately on `req.on('close')` and `res.on('close')`.
4. **Hardened Caching & No External Redirects:**
   - Changed `Cache-Control` from `public, max-age=3600` to **`private, no-store`** + `X-Content-Type-Options: nosniff`.
   - Removed `res.redirect(lesson.videoUrl)` — unsupported external URLs return `400 UNSUPPORTED_IN_PLATFORM_MEDIA_SOURCE` instead of redirecting students off-platform.
   - Google Drive fallback returns clean Arabic `502 DRIVE_UPSTREAM_UNAVAILABLE` when Drive returns HTML/403 (never piping HTML to `<video>` or redirecting to Drive).
