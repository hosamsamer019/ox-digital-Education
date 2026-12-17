# Phase 1.9 — Workstreams D & E: Video Streaming, AI Metrics & Parent/Child Isolation Audit

**Classifications:**
- **Workstream D — Video Streaming Authorization (`SEC-04`):** **`INDEPENDENTLY VERIFIED`**
- **Workstream E — AI Metrics, Parent/Child & QuestionBank Isolation (`SEC-07`):** **`INDEPENDENTLY VERIFIED`**

---

## 1. Workstream D — Video Streaming Authorization (`INDEPENDENTLY VERIFIED`)
- **Complete Route Inventory (`services/course-service/src/routes/course.routes.ts:42-45`):**
  - `GET /lessons/:id/video-ticket` (Bearer JWT + `checkUserEnrollment`)
  - `GET /lessons/:id/stream` (`streamLessonVideo`)
  - `GET /lessons/:id/hls` & `GET /lessons/:id/hls/*` (`streamLessonHls`)
  - Confirmed zero alternate video/HLS routes across `services/course-service/src/routes/*.ts`.
- **Classification vs Controller Parity:**
  - `classifyStreamingPath` (`course-service/src/middlewares/auth.middleware.ts:34-48`): strips `?query`/`#hash`, decodes once, rejects residual `%[0-9a-f]{2}`, `\`, `\0` (`400`), and matches `/\/lessons\/([a-zA-Z0-9_-]+)\/(stream|hls)(\/|$)/i` case-insensitively.
  - Standard JWT branch (`L119-127`) rejects video tickets (`403`) and deletes any client-supplied `decoded.purpose` / `decoded.lessonId`.
  - Both `streamLessonVideo` (`course.controller.ts:1820-1825`) and `streamLessonHls` (`L2005-2010`) enforce `req.user.purpose === 'video-stream'` (`401 VIDEO_TICKET_REQUIRED`) and `req.user.lessonId === req.params.id` (`403`).
- **Cryptographic, Account-State & HLS Boundary Controls:**
  - `videoToken.service.ts:19-45,70-101`: Production requires dedicated `VIDEO_TOKEN_SECRET` distinct from `JWT_SECRET` (fail-closed); verifies expiry, `purpose`, `type`, and `lessonId`.
  - `auth.middleware.ts:73-112`: Enforces `isSessionRevokedForUser` (`503` fail-closed), `verifyAuthoritativeAccountState`, and `mustChangePassword` (`403`).
  - `course.controller.ts:1837,2050`: Enforces `checkUserEnrollment` (authoritative institution match, published status, financial access, enrollment); HLS subpath traversal (`L2070-2107`) blocks `..`, non-`.m3u8`/`.ts`, and prefix escapes.

---

## 2. Workstream E — AI Metrics, Parent/Child & QuestionBank Isolation (`INDEPENDENTLY VERIFIED`)
- **AI Performance Metrics (`services/ai-service/src/services/monitor.service.ts`, `ai-service/src/index.ts`, `openrouter.client.ts`):**
  - `aiRequestContext = new AsyncLocalStorage<{ req?: any }>()` (`monitor.service.ts:7`) is mounted globally in `ai-service/src/index.ts:56` before all routes and `verifyToken`.
  - `AIPerformanceMonitor.record()` (`L51-55`) attributes records dynamically from `aiRequestContext.getStore()?.req?.user?.institutionId` (or `null` for background/unattributed work). Concurrent `Promise.all` workers in `generator.service.ts:221-287` inherit their originating request's ALS store without cross-tenant contamination.
  - `getMetrics(institutionId)` (`L75-80`) and `getRecentRecords(institutionId)` (`L144-147`) fail closed (zeroed summary / `[]`) on missing/blank `institutionId`, never exposing `institutionId: null` records. `GET /api/ai/metrics` (`index.ts:384-397`) enforces `ADMIN && isPrimaryManager === true && Boolean(institutionId)` and returns `recent: []`.
  - *Non-blocking observations:* Shared `MAX_RECORDS = 1000` array can experience noisy-neighbor eviction (no data leakage); `chatCompletionStream()` (`openrouter.client.ts:258-342`) does not record metrics; ALS propagation itself should get a dedicated concurrent unit test.
- **Parent/Child Isolation (`services/user-service/src/controllers/user.controller.ts:1030-1068`):**
  - `getParentChildren` requires `parentId` (`401`), `role === 'PARENT'` (`403`), and authoritative `institutionId` (`403`), querying `where: { parentId, institutionId, deletedAt: null }` with safe projection. *(Non-blocking note: `getLinkedRelationships:1556-1559` relies on link-time `linkParentStudent` enforcement rather than a redundant `institutionId` filter on `children`.)*
- **QuestionBank Isolation (`services/course-service/src/controllers/question.controller.ts:24-277`):**
  - All CRUD endpoints enforce `TEACHER` or canonical PM, fail closed (`403`) on missing/mismatched `institutionId`, and `getQuestions:91-93` restricts PM fallback strictly to `{ institutionId: null, creator: { institutionId } }`.
