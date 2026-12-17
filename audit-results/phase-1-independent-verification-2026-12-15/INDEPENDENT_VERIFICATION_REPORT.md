# OX-DIGITAL Education — Independent Phase 1 Security Remediation Verification Report

**Verification Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Authorized Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Branch / HEAD Verified:** `main` / `596513b64e7ee6c135cb331f0e43a3af77283865`  
**Mode:** Strictly READ-ONLY Independent Adversarial Review (zero source, test, DB, schema, migration, `.env`, or Git modifications).

---

## 1. Executive Verdict

**PHASE 1 REMEDIATION IS NOT FULLY COMPLETE — FURTHER TARGETED REMEDIATION REQUIRED BEFORE ACCEPTANCE.**

While the Phase 1 remediation closed several major vulnerabilities and passed all 48 unit/regression tests and `tsc --noEmit` across 6 packages, independent code-level and cross-service verification identified **significant remaining vulnerabilities and unit-test-vs-integration gaps** across 8 of the 10 findings:

- **INDEPENDENTLY VERIFIED (2):** `SEC-06`, `SEC-08`
- **PARTIALLY VERIFIED (6):** `SEC-01`, `SEC-03`, `SEC-04`, `SEC-07`, `SEC-09`, `SEC-10`
- **NOT VERIFIED (2):** `SEC-02`, `SEC-05`
- **REGRESSION DETECTED (0):** None
- **BLOCKED (0):** None

---

## 2. Critical Fixes That Pass Unit Tests But Remain Unsafe in Real Service Integration

1. **SEC-05 — Dead-Code Magic-Byte Validation & Unauthenticated `/uploads`:**
   - `validateMagicBytes` and `generateSafeStorageFilename` in `services/course-service/src/middlewares/upload.middleware.ts:42-82` are **never called by any production route or controller** (only called directly by the unit test).
   - Real question asset uploads (`assessment.controller.ts:1192` → `storage.adapter.ts:214-221,286`) still derive extensions from `path.extname(originalName)`.
   - `app.use('/uploads', ...)` (`course-service/src/index.ts:41-69`) has **no authentication** (`verifyToken`) and exposes private assessment assets to unauthenticated requests.
2. **SEC-03 — ESM Module-Load Env Bug Breaks Stripe & Paymob HMAC Bug in Real Runtime:**
   - `course-service/src/index.ts:11` imports `paymentRoutes` **before** `dotenv.config()` (line 20). `stripe.provider.ts:15-21` constructs `stripe` at module load, leaving `stripe === null` in real runtime (every Stripe webhook fails with `503`).
   - `paymob.provider.ts:119,127` hashes `String(payload.obj.order)` which evaluates to `"[object Object]"` on real Paymob payloads instead of `payload.obj.order.id`.
   - `payment.controller.ts:123-127` allows `NaN < expectedAmount` (`false`) to bypass underpayment detection, crashes with 500 on non-JSON `req.body.hmac`, and runs failure transitions outside `$transaction`.
3. **SEC-10 — Redis Session Revocation Missing in `ai-service` and `analytics-service`:**
   - `isSessionRevokedForUser` is called in `auth-service`, `user-service`, `course-service`, and Socket.IO, but is **never imported or called** in `services/ai-service/src/middlewares/auth.middleware.ts` or `services/analytics-service/src/middlewares/auth.middleware.ts`.
   - Neither `changePassword` (`auth.controller.ts:518-608`) nor `updateUser` password changes (`user.controller.ts:731-766`) call `revokeAllUserSessions`.
4. **SEC-02 — Mutation Handlers Still Unscoped & WebSocket / Submission Answer Leaks:**
   - `createExam`, `updateExam`, `deleteExam` (`exam.controller.ts:285-476,820-844`) and `createHomework`, `updateHomework`, `deleteHomework` (`homework.controller.ts:356-510,710-734`) still have **zero `institutionId` checks** (cross-tenant write/delete by any `ADMIN`).
   - `getHomeworkDetails` (`homework.controller.ts:292,319`) uses `include: { submissions: true }`, leaking **all students' submissions** to any enrolled student.
   - `createExam:344`, `updateExam:458`, and `createHomework:405` emit raw unsanitized `exam`/`homework` objects (including answer keys) to `io.to('course:...')`!
   - `submitHomework:660` allows students to supply `grade` in `req.body` for non-MCQ homeworks (`questions.length === 0`).
5. **SEC-04 — Query-String `?x=/stream&token=<JWT>` Bypass in `course-service`:**
   - `course-service/src/middlewares/auth.middleware.ts:25-39` checks `origUrl.includes('/stream')` on `req.originalUrl` (which includes query string). Passing `?x=/stream&token=<ordinary_JWT>` on any `course-service` endpoint bypasses the query-token restriction and falls through to `jwt.verify(token, JWT_SECRET)`.
   - Ordinary Bearer JWTs are also still accepted on `/stream` and `/hls`, and the video-ticket branch skips `dbUser.mustChangePassword`.
6. **SEC-09 — Cross-Tenant Existing-User Overwrite in `acceptInvitation`:**
   - `auth.controller.ts:737-752` overwrites `name`, `password`, `role: 'ADMIN'`, `isPrimaryManager: true`, and `institutionId` of **any existing user** whose email matches `invitation.email` (only `'admin@edu.com'` is blocked), without checking whether the user already belongs to another institution or revoking prior sessions.
7. **SEC-01 & SEC-07 — Remaining Cross-Tenant / Answer-Key Leaks:**
   - `analytics.controller.ts:209-210,633-634` (`getParentAnalytics` & `getStudentReport`) serialize raw `exam: true` & `homework: true` (leaking unsanitized `exam.questions` answer keys to students/parents).
   - `analytics.controller.ts:774-830` (`getAIStats`) exposes all institution chats to any teacher; `academicAssessment.service.ts` & student overview/charts/recent lack `institutionId` filters.
   - `ai-service/src/index.ts:401-413` (`GET /api/ai/metrics`) leaks process-wide cross-tenant metrics.
   - `question.controller.ts:24-52,216-248` (`createQuestion`/`createQuestionsBatch`) do not persist `institutionId`, and `updateQuestion:138`/`deleteQuestion:197` fail open when `questionInstId` is null.
   - `user.controller.ts:727` (`updateUser`) allows cross-tenant `centerGroupId` assignment.

---

## 3. Recommended Next Step (Phase 1.5 Security Closure)

Request explicit approval for a focused **Phase 1.5 Security Closure** pass to close every remaining gap identified above, accompanied by real Express/router-level (`supertest` or invoked middleware/handler) runtime behavioral tests replacing the static string-match tests.
