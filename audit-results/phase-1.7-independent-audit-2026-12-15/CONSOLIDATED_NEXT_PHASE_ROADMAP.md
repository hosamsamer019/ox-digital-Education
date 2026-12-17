# OX-DIGITAL Education — Consolidated Next-Phase Roadmap

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Authorized Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Purpose:** Single, dependency-aware, prioritized roadmap consolidating all Phase 1.7 independent security findings, payment integrity gaps, financial architecture unification, operational reliability, and frontend/UX remediation into practical work packages.

---

## Priority 0 — Security Blockers (Immediate Pre-Acceptance Closure — Local Source Only)

### Work Package P0-A: Phase 1.8 — Critical Security & Cross-Service Runtime Closure
- **Scope:** Close every newly uncovered Phase 1.7 security blocker without schema changes:
  1. **`D-01` (`SEC-10` CRITICAL):** Call `initRedis()` on startup in `services/course-service/src/index.ts`, `services/user-service/src/index.ts`, `services/ai-service/src/index.ts`, and `services/analytics-service/src/index.ts` (matching `auth-service/src/index.ts:35`).
  2. **`C-01` / `C-02` / `C-03` / `C-04` (`SEC-05` CRITICAL/HIGH):**
     - Fix `/uploads` static guard in `services/course-service/src/index.ts:49-81` to check the **resolved** path against `assessment-assets` (`resolved === privateDir || resolved.startsWith(privateDir + path.sep)`), add `fs.realpathSync` symlink checks in `index.ts` and `privateAsset.controller.ts`, and relocate private assets outside the public `uploads` root where feasible.
     - Prevent public R2/Supabase URLs for private `assessment-assets` in `storage.adapter.ts:229-265` (route through authorized endpoint or short-lived signed URLs).
     - Harden `linkQuestionAssetsToAssessment`, `deleteQuestionAsset`, and `getAssessmentAssets` in `assessment.controller.ts:1115-1316` with `institutionId`, `isPrimaryManager`, and `assessmentId: null` ownership guards.
  3. **`SEC-02` CRITICAL (`/api/assessments` mirror bypass):** Mount `tenantContextMiddleware({ requireTenant: true })` on `services/course-service/src/routes/assessment.routes.ts` and enforce authoritative `institutionId`, canonical `isPrimaryManager`, role/enrollment ownership, and answer-key sanitization across all handlers in `assessment.controller.ts`.
  4. **`D-02` (`SEC-04` MEDIUM):** Add `/i` flag to `/lessons/:id/(stream|hls)` regex in `services/course-service/src/middlewares/auth.middleware.ts:35` and enforce `purpose === 'video-stream'` inside `streamLessonVideo` and `streamLessonHls` (`course.controller.ts:1819,2000`).
  5. **`SEC-07` MEDIUM:** Partition `AIPerformanceMonitor` (`services/ai-service/src/services/monitor.service.ts` + `index.ts:401-418`) by `institutionId`, add `institutionId` filter to `getParentChildren` (`user.controller.ts:1041`), tighten `question.controller.ts:91` fallback to `institutionId: null`, and add `status: 'ACTIVE'` to `studentTeacherLinks` queries.
  6. **`SEC-03` Source-Level Hardening (Non-Schema):** Unify Stripe webhook keying on `payment_intent` ID (`session.payment_intent`), fail closed on null `course.institutionId` (`payment.controller.ts:32`) and missing `verification.currency` (`L142`), populate `institutionId`/`branchId` on `Payment.create`, add `pg_advisory_xact_lock` on failure branch (`L190-195`), check Paymob `x-paymob-hmac` + `pending`/`is_voided`/`is_refunded`/`error_occured`/`integration_id`, and normalize Fawry signature casing.
- **Dependencies:** None.
- **Risk:** LOW (focused security fixes; zero schema changes).
- **Database Authorization Required?** **NO** (local source-code & test changes only).
- **Acceptance Tests:** Full Express supertest-style tests for `/uploads/./assessment-assets/<uuid>.png` -> `403`/`404`, `/lessons/:id/STREAM` with Bearer JWT -> `401`, `/api/assessments` cross-tenant read/write/delete -> `403`/`404`, production-mode `initRedis()` boot check across all 5 services, and multi-tenant `GET /api/ai/metrics` isolation.
- **Expected Deliverables:** Remediated source files, expanded behavioral regression tests, and independent re-verification turning `SEC-02`, `SEC-04`, `SEC-05`, `SEC-07`, `SEC-10` to `INDEPENDENTLY VERIFIED`.

---

## Priority 1 — Financial Correctness & Authoritative Schema (Phase 2 — Requires Separate DB Authorization)

### Work Package P1-A: Phase 2A — Authoritative Financial & Payment Schema Migration
- **Scope:**
  1. Reconcile broken Prisma migration history (`20261105` vs `20261106`, missing `GRACE_PERIOD`/`LOCKED` enums).
  2. Add `ownerTeacherId` to `Cashbox` (`schema.prisma:919-947`) with unique `(institutionId, branchId, ownerTeacherId)` constraint.
  3. Add `@unique` on `Payment.providerOrderId` (or composite `(provider, providerOrderId)`) and create `WebhookEvent(id, provider, eventId @unique, processedAt)` deduplication table.
  4. Migrate `Payment.amount`, `Course.price`, and 10 BRD money columns from `Float` to `@db.Decimal(12, 2)`.
  5. Add `institutionId` + `uploaderId` to `TemporaryAsset` (enabling safe draft asset previews) and `isHistoricalSettlement` flag for BRD cutover; remove `onDelete: Cascade` from `StudentAuditLog`.
- **Relevant Files:** `packages/database/prisma/schema.prisma`, `packages/database/prisma/migrations/*`.
- **Dependencies:** P0-A completed.
- **Risk:** HIGH (schema & data-type migration).
- **Database Authorization Required?** **YES — Explicit separate database & migration authorization required.**
- **Local Source Only?** **NO.**
- **Acceptance Tests:** Clean `prisma migrate deploy` on disposable Postgres, DB-level duplicate `providerOrderId` rejection (`P2002`), decimal precision tests, and teacher-owned cashbox relational constraints.

### Work Package P1-B: Phase 2B — Unified Financial Ledger & Dual-Control Closure
- **Scope:**
  1. Route `CollectionDeskPage` / BRD payments into Institutional Accounting Core (`Collection`, `CollectionTender`, `CashboxTransaction`, atomic branch sequential receipt in `Africa/Cairo`).
  2. Implement automatic teacher cashbox provisioning on teacher-branch assignment and separate owner (`ownerTeacherId`) from operator (`recordedById`).
  3. Implement `WALLET -> OTHER` tender mapping with metadata preservation (`collections.controller.ts`).
  4. Add `GET /api/accounting/reversals`, fix `onReversalRequested` notification target to `ACCOUNTANT`, add Accountant reversal review UI, and retire unilateral BRD `cancelPayment`.
  5. Wrap `reconcileCashbox` in `$transaction`, add Manager discrepancy resolution endpoint & `ApprovalsPage` tab, allow `TEACHER` to view own submitted expenses (`GET /api/accounting/expenses`), enforce `disbursedById !== approvedById`, and write `FinancialAuditEvent` on all financial mutations.
  6. Unify grade/group pricing conflict checks across all collection paths and verify Paymob/Fawry callbacks against official provider documentation before any staging payment simulation.
- **Relevant Files:** `services/user-service/src/controllers/accounting/*`, `brdSubscription.service.ts`, `notificationEvent.service.ts`, `apps/frontend/src/app/components/accountant/*`, `ApprovalsPage.tsx`.
- **Dependencies:** P1-A completed.
- **Risk:** MEDIUM-HIGH (core accounting workflows).
- **Database Authorization Required?** **NO** (once P1-A schema is applied; requires local verification DB testing).
- **Acceptance Tests:** End-to-end mocked + isolated-DB tests for Teacher/Accountant collection into teacher cashbox, WALLET->OTHER metadata, Manager-request/Accountant-approve reversal, discrepancy resolution, and Cairo sequential receipt numbering.

---

## Priority 2 — Operational Reliability & Local Environment Hardening (Local Source Only)

### Work Package P2-A: Local Dev & Docker Safety Hardening
- **Scope:**
  1. **Fix `stop_server.bat` (HIGH):** Replace production `docker compose -p ox-digital-education ... stop` with safe local-dev process shutdown matching `start server.bat`'s `OX-DIGITAL *` windows (or create dedicated `stop_local_dev.bat` and clearly label/protect prod compose scripts).
  2. **Remove `.env.production` backfill in `services/ai-service/src/index.ts:25`:** Never load `.env.production` in non-production local runs.
  3. **Harden Docker Compose files:** Prefix `127.0.0.1:` on dev ports in `docker-compose.yml`, decouple `docker-compose.isolated-dev.override.yml` from production `ox-digital-network`, and fix `docker-compose.staging.yml` Postgres port/comment conflict.
  4. **Verify Production Operational Checklist (Pre-Staging Gate):** Provision distinct >=32-char `VIDEO_TOKEN_SECRET`, enforce Redis auth & healthchecks across all 5 services, and verify `NODE_ENV=production` fail-closed startup.
- **Relevant Files:** `stop_server.bat`, `stop.bat`, `services/ai-service/src/index.ts`, `docker-compose.yml`, `docker-compose.isolated-dev.override.yml`, `docker-compose.staging.yml`.
- **Dependencies:** None (can be bundled with P0-A or executed immediately after).
- **Risk:** LOW.
- **Database Authorization Required?** **NO.**
- **Local Source Only?** **YES.**
- **Acceptance Tests:** Dry-run script inspection, `docker compose config` validation, and `ai-service` env-loading unit test.

---

## Priority 3 — Frontend & User Experience Consolidation (Local Source Only)

### Work Package P3-A: Frontend Integration, Role UX & Workflow Completion
- **Scope:** Consolidate remaining frontend defects from `full-audit-2026-12-15/AUDIT_REPORT.md` and Phase 1.7:
  1. Auto-fetch authoritative unified price in `CollectionDeskPage.tsx` (eliminate manual `0` price entry).
  2. Build Accountant Reversal Approval UI queue and Manager Cashbox Discrepancy Resolution tab in `ApprovalsPage.tsx`.
  3. Build simple Teacher Operational Collection & Expense Submission/Tracking UI (no accounting jargon).
  4. Fix remaining broken routes, dead buttons, `localStorage` key inconsistencies, pagination, RTL/Arabic localization gaps, and Parent asset access (`checkUserEnrollment` parent-child linkage in `privateAsset.controller.ts:74`).
- **Relevant Files:** `apps/frontend/src/app/components/accountant/*`, `apps/frontend/src/app/components/teacher/*`, `apps/frontend/src/app/pages/*`, `services/course-service/src/controllers/privateAsset.controller.ts`.
- **Dependencies:** P0-A and P1-B (for accounting endpoints).
- **Risk:** LOW-MEDIUM.
- **Database Authorization Required?** **NO.**
- **Local Source Only?** **YES.**
- **Acceptance Tests:** React Testing Library + Vite production build (`vite build`) + local browser verification on `127.0.0.1:5173`.

---

## Priority 4 — Future Architecture & Staging Preparation (Requires Separate Authorization)

### Work Package P4-A: Staging Readiness & Live Payment Gate
- **Scope:**
  1. Execute live PostgreSQL multi-tenant integration tests & concurrent `Promise.all` webhook race tests against an authorized disposable staging DB.
  2. Independently verify Paymob & Fawry HMAC algorithms against official vendor documentation and sandbox webhooks (requires separate external-sandbox authorization).
  3. Add observability (structured request/correlation IDs, Redis/DB readiness probes, financial reconciliation alerts) and performance indexing.
- **Dependencies:** P0-A, P1-A, P1-B, P2-A, P3-A all completed and independently verified.
- **Database / Staging Authorization Required?** **YES — Separate explicit authorization required before any staging deployment, external provider sandbox call, or production activation.**
