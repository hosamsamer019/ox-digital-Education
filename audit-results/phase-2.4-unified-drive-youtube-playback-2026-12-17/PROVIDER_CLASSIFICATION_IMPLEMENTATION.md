# Phase 2.4 — Provider Classification Implementation

**Date:** 2026-12-17  
**Implemented Files:**
- `services/course-service/src/services/videoProvider.service.ts`
- `apps/frontend/src/app/utils/videoProvider.ts`

---

## Strict `URL`-Based Classification Rules

- **`google-drive`:** Exact hostnames `drive.google.com` or `docs.google.com` with `/file/d/<id>`, `/open?id=<id>`, or `/uc?id=<id>` matching `^[A-Za-z0-9_-]{10,128}$`.
- **`youtube`:** Exact hostnames `youtube.com`, `www.youtube.com`, `m.youtube.com`, `youtube-nocookie.com`, `www.youtube-nocookie.com` (`/watch?v=<id>`, `/embed/<id>`, `/shorts/<id>`, `/live/<id>`) or `youtu.be/<id>` with strict 11-character ID validation `^[A-Za-z0-9_-]{11}$`.
- **`local`:** `/uploads/...`, `uploads/...`, or `local:...` with path-traversal rejection (`..`, `\0`, leading `/`).
- **`empty` / `invalid` / `unsupported`:** Never guesses from substring matches (e.g., `https://evil.example/drive.google.com/file/d/...` is classified as `unsupported`).
- Existing database URLs are never rewritten or migrated.
