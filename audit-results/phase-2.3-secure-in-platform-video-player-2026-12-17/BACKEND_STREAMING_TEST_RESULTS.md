# Phase 2.3 — Backend Streaming Test Results

**Date:** 2026-12-17  
**Archived Log:** `logs/vitest_course_service.log`, `logs/tsc_course_service.log`

---

- **`services/course-service` TypeScript (`tsc --noEmit`):** **PASS (`EXIT=0`)**
- **`services/course-service` Vitest (`21 / 21 PASS`, `EXIT=0`):**
  - `phase2_3_video_streaming.test.ts`: **10 / 10 PASS** (synthetic 64-byte `.mp4` fixture in `uploads/`, cleaned up in `afterEach`):
    1. Rejects ordinary API JWT (`401 VIDEO_TICKET_REQUIRED`)
    2. Rejects mismatched `lessonId` ticket (`403`)
    3. Rejects unenrolled student (`403`)
    4. Rejects unpublished lesson (`403`)
    5. `HEAD` returns `200`, `Accept-Ranges: bytes`, `Content-Length: 64`, `Cache-Control: private, no-store`, empty body
    6. Full-file `GET` streams `200` with exact 64 bytes
    7. `Range: bytes=0-9` streams `206 Partial Content`, `Content-Range: bytes 0-9/64`, exact 10 bytes
    8. Malformed / out-of-bounds `Range` returns `416` with `Content-Range: bytes */64`
    9. `?variant=homework` streams homework video range + path traversal `/uploads/../../.env` returns `400`
    10. Unsupported external URL returns `400 UNSUPPORTED_IN_PLATFORM_MEDIA_SOURCE` (never `302` redirect)
  - `brd_fr01_fr09_acceptance.test.ts`: **6 / 6 PASS**
  - `phase2_0_stability_and_low_fixes.test.ts`: **5 / 5 PASS**
