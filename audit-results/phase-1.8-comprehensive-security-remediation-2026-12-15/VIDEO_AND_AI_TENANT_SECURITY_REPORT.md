# Phase 1.8 — Video, AI Metrics & Parent Isolation Security Report (`SEC-04` & `SEC-07`)

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Classifications:** `SEC-04` = **`INDEPENDENTLY VERIFIED`** | `SEC-07` = **`INDEPENDENTLY VERIFIED`**

---

## 1. Video Authentication & Case-Sensitivity (`SEC-04`)
- **Root Cause (Phase 1.7):** `course-service/src/middlewares/auth.middleware.ts:35` matched `/lessons/:id/(stream|hls)` case-sensitively while Express matches routes case-insensitively, letting `/STREAM` or `/HLS` accept an ordinary API Bearer JWT.
- **Remediation:**
  - Extracted `classifyStreamingPath(rawUrl)` (`course-service/src/middlewares/auth.middleware.ts:34-48`): strips query/fragment, decodes once, rejects residual percent-encoding (double-encoding like `%252f`), backslashes, and NUL bytes (`400`), and matches `/\/lessons\/([a-zA-Z0-9_-]+)\/(stream|hls)(\/|$)/i` case-insensitively.
  - Strips any client-supplied `purpose`/`lessonId` claims on non-streaming JWT paths (`L124-127`) and sets `req.user.purpose = 'video-stream'` + `req.user.lessonId = videoTicket.lessonId` exclusively in the verified video-ticket branch (`L107-108`).
  - Added controller defense-in-depth in `streamLessonVideo` (`course.controller.ts:1820-1825`) and `streamLessonHls` (`L2005-2010`): explicitly requires `req.user.purpose === 'video-stream'` (`401 VIDEO_TICKET_REQUIRED`) and `req.user.lessonId === id` (`403`).
- **Verified Cases (`phase1_8_security_remediation.test.ts` + `phase1_6_security_closure.test.ts`):** `/stream`, `/STREAM`, `/StReAm`, `/stream/`, `/hls`, `/HLS`, `/HlS/master.m3u8`, `/LESSONS/l1/STREAM`, `%2f`, `%252f`, `?x=/stream&token=...`, expired ticket, wrong lesson, `mustChangePassword`, deleted account, production `VIDEO_TOKEN_SECRET` missing/`=== JWT_SECRET`.

---

## 2. AI Metrics Tenant Partitioning & Parent-Child Isolation (`SEC-07`)
- **AI Performance Metrics (`services/ai-service/src/services/monitor.service.ts` & `services/ai-service/src/index.ts`):**
  - Added `aiRequestContext` (`AsyncLocalStorage`) middleware in `ai-service/src/index.ts` so every `AIPerformanceMonitor.record(...)` attributes the record to the authenticated caller's `institutionId` (or `null` if absent).
  - Updated `AIPerformanceMonitor.getMetrics(institutionId)` and `getRecentRecords(institutionId)` to filter strictly by `r.institutionId === institutionId` and **fail closed** (return empty zero summary) when `institutionId` is missing/blank.
  - Updated `GET /api/ai/metrics` to pass `institutionId` to `AIPerformanceMonitor.getMetrics(institutionId)`.
- **Parent-Child Isolation (`services/user-service/src/controllers/user.controller.ts:1030-1068`):**
  - `getParentChildren` now extracts authoritative `institutionId`, fails closed (`403`) if missing, requires `role === 'PARENT'`, and queries `where: { parentId, institutionId, deletedAt: null }`.
- **QuestionBank Tightening (`services/course-service/src/controllers/question.controller.ts:89-93`):**
  - Changed Primary Manager query from `{ OR: [{ institutionId }, { creator: { institutionId } }] }` to `{ OR: [{ institutionId }, { institutionId: null, creator: { institutionId } }] }`, preventing cross-tenant leakage if a creator is reassigned.
