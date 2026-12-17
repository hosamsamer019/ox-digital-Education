# OX-DIGITAL Education — Full Project Comprehensive Functional, Technical, Security & Quality Audit

**Audit Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Authorized Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Git Repository:** `https://github.com/hosamsamer019/ox-digital-Education.git`  
**Branch / Baseline HEAD:** `main` / `596513b64e7ee6c135cb331f0e43a3af77283865`  
**Audit Mode:** Strictly READ-ONLY (zero application source edits, zero schema/migration/DB writes, zero Git mutations, zero package changes, loopback `127.0.0.1` only).

---

## 1. Executive Summary

OX-DIGITAL Education is a TypeScript monorepo consisting of a React/Vite frontend (`apps/frontend`), five Express/Node HTTP microservices (`auth-service`, `user-service`, `ai-service`, `course-service`, `analytics-service`), one BullMQ/FFmpeg background worker (`video-worker`), and two shared packages (`packages/database` with Prisma/PostgreSQL and `packages/shared`).

While the local development stack runs cleanly on `127.0.0.1` (all 6 HTTP endpoints healthy, 18/18 Admin routes rendering with 0 console/network errors, 23/23 Phase 1 regression tests passing, and `tsc --noEmit` passing with 0 errors), **this deep end-to-end audit uncovered serious architectural, security, financial, database, and UX defects** that prevent the platform from being classified as production-ready or functionally complete:

- **Security (3 CRITICAL, 7 HIGH, 7 MEDIUM):** Severe multi-tenant data leakage and raw bcrypt password hash exposure in `analytics-service` and `GET /api/users/profile`; unscoped `exam`/`homework` endpoints and student exam-answer leakage in `course-service`; payment webhook signature forgery/sabotage; 4-hour `?token=` video stream tickets accepted as full API Bearer tokens by 3 services; unauthenticated `/uploads` with Stored XSS risk; broken `acceptInvitation` role mismatch; and missing session revocation on password reset.
- **Financial Architecture (Broken / Contradictory):** Three disconnected financial systems coexist (Institutional Accounting Core, BRD Subscriptions, Legacy `Payment`). Payments recorded on the Accountant `CollectionDeskPage` (`brdSubscription.service.ts`) **never** update `Cashbox` balances, daily reconciliations, or Accounting Core reports. `Cashbox` lacks a teacher owner column, 13 monetary columns use `Float` instead of `Decimal`, `WALLET` is rejected by Accounting Core instead of mapped to `OTHER`, and BRD allows unilateral Manager cancellation without Accountant approval.
- **Database Integrity (1 BLOCKER Migration Conflict):** `20261105_monthly_fee_access_control` alters `"StudentObligation"` before `20261106_institutional_accounting_core` creates it (`prisma migrate deploy` fails on any fresh DB). `FinancialAccessStatus` migrations lack `GRACE_PERIOD`/`LOCKED`. 37 of 64 tables have RLS disabled.
- **Frontend & UX Defects:** `<Toaster />` from `sonner` is **never mounted** (silently dropping all toasts across 19 files); `SharedLayout` global search is dead; `/admin/risk` displays 100% hardcoded static AI percentages and 3 dead buttons; `FinancialRestrictedPage` causes an infinite redirect loop after payment clearance; `AccountantReportsPage` reads the wrong `localStorage` key; 60+ pages hardcode `dir="rtl"` breaking English LTR mode; and 1,861/3,533 (52.7%) English translations contain garbled Arabic/English mixes.

**Overall Verdict:** **NOT READY FOR PRODUCTION — READY FOR PHASED REMEDIATION IN LOCAL DEVELOPMENT** (fix CRITICAL security & tenant isolation first, then Phase 2 financial & migration unification).

---

## 2. Project Inventory & Traceability Matrix

### 2.1 Monorepo Components
| Component | Path | Port (`127.0.0.1`) | Primary Responsibility | Live Status |
|---|---|---|---|---|
| Frontend SPA | `apps/frontend` | `5173` | React 18 + Vite + Tailwind + Axios multi-role UI | Running (`200 OK`) |
| Auth Service | `services/auth-service` | `4001` | Login, JWT/refresh rotation, Redis blocklist, password reset, invitations | Running (`200 OK`) |
| User Service | `services/user-service` | `4002` | Users, branches, attendance, notifications, Accounting Core, BRD Subscriptions, avatars, PDF receipts | Running (`200 OK`) |
| AI Service | `services/ai-service` | `4003` | OpenRouter chat/SSE, math solver, MCQ generator, AI analytics | Running (`200 OK`, `openRouterConfigured: false`) |
| Course Service | `services/course-service` | `4004` | Courses, lessons, HLS/signed video tickets, assessments, legacy exams/homework, uploads, payments, Socket.IO | Running (`200 OK`) |
| Analytics Service | `services/analytics-service` | `4005` | Admin/teacher/student/parent analytics, risk analytics, legacy Stripe webhook | Running (`200 OK`) |
| Video Worker | `services/video-worker` | N/A (BullMQ) | `video-transcode-queue` FFmpeg HLS transcoding + R2 upload | Optional (not running) |
| Database Package | `packages/database` | `5435` (PG) | Prisma schema (`64` models, `32` enums, `156` FKs, `240` indexes), client, target guard | Running (`ox-digital-verify-postgres`) |
| Shared Package | `packages/shared` | `6385` (Redis) | Redis client/blocklist, CORS, Pino logger, error handler, tenant context, unused accounting domain engine (15 files) | Active (`ox-digital-verify-redis` `PONG`) |

### 2.2 Abandoned, Duplicate, Unused & Clutter Inventory
- **Repo Root Clutter:** `614` files in repo root, including `537` historical `.md` reports, `41` ad-hoc `test_*`/`verify_*` scripts, and duplicate `.bat` files (`start.bat`, `stop.bat` legacy vs `start server.bat`, `start_server.bat`, `stop_server.bat`).
- **Dead Backend Code:** `packages/shared/src/accounting/*` (15 domain engine files — 0 imports in `services/`); `services/course-service/src/middlewares/rateLimiter.ts:12` (`apiRateLimiter` never mounted); `packages/shared/src/middleware.ts:38` (`requireOwnership` no-op); unreachable `GET /api/courses/uploads` (`course.routes.ts:54` shadowed by `GET /:id` at `:46`); duplicate `GET /health` (`ai-service/src/index.ts:501`).
- **Dead Frontend Code:** `PrimaryManagerDashboard.tsx` (lazy-imported at `App.tsx:21`, never routed) + 6 transitive dead pages (`PrimaryManagerHomePage`, `ManagerStudentsPage`, `ManagerTeacherIncomePage`, `ReceiptsPage`, `primary-manager/ReportsPage`, `primary-manager/mockData.ts`); unused `admin/SubscriptionPage.tsx`, `admin/VideosManagementPage.tsx`, `accountant/mockData.ts`, `TeacherProfilePage.tsx`, `ParentSubscriptionPage.tsx`, `student-shared/ProfilePage.tsx`, `LessonsPage.tsx`, both `VideosPage.tsx`; 38/61 unused `components/ui/*` scaffolds.
- **Duplicate Frontend Modules:** 6 near-duplicate pages between `student-online/*` and `student-center/*`.
- **Unused Dependencies:** Frontend `jsonwebtoken`, `jws`, `@mui/material`, `@mui/icons-material`, `@emotion/*`, `react-slick`, `react-dnd*`; `ai-service` `@google/generative-ai`; `auth-service` `@supabase/storage-js`; root `package.json` declares `pnpm@8.15.4` while using `npm` + `package-lock.json`.

---

## 3. Screen-by-Screen Frontend Inspection Matrix

### 3.1 Public, Auth & External Routes
| Route | Component | Guard | Live Check / Static Findings | Status |
|---|---|---|---|---|
| `/` | `LandingPage` | Public | Renders (`dir="rtl"`, 0 overflow, 0 errors); `index.html` has hardcoded `https://your-domain.com/` | PARTIAL |
| `/login` | `LoginPage` | Public | Live login verified (`POST /api/auth/login` 200 → `/admin/home`) | PASS |
| `/admin/login` | `AdminLoginPage` | Public | Only checks `role === 'ADMIN'` (`:22`); misses `PRIMARY_MANAGER` & `mustChangePassword` (`:39`) | PARTIAL |
| `/forgot-password` | `ForgotPasswordPage` | Public | Renders cleanly; hardcoded `dir="rtl"` (`:37`) | PARTIAL |
| `/reset-password` | `ResetPasswordPage` | Public | Hardcoded `dir="rtl"` (`:45`); backend reset does not revoke active refresh tokens | PARTIAL |
| `/first-login/change-password` | `FirstLoginChangePasswordPage` | Self-guarded | Hardcoded `dir="rtl"` (`:110`); `login()` omits `mustChangePassword` from JWT | PARTIAL |
| `/financial-restricted` | `FinancialRestrictedPage` | Self-guarded | **BUG (`:59-68`):** Mutates `localStorage` without calling `AuthContext.updateUser()`, causing redirect loop back to `/financial-restricted` | FAIL |
| `/external-exam*` | `ExternalExamPage` / `TakingPage` | Public/Guest | Renders (`0` errors); hardcoded `dir="rtl"` (`:189`, `:406-934`) | PARTIAL |
| `/unauthorized` | `PermissionDeniedPage` | Public | Live role-forbidden redirects verified for `/accountant/*`, `/teacher/*`, `/student/*`, `/parent/*` | PASS |
| `*` (404) | Redirect `/` | Public | Live check `/nonexistent-audit-route` → `/` (0 errors) | PASS |

### 3.2 Admin / Primary Manager Routes (`/admin/*`, `AdminDashboard.tsx`)
*(All 18 routes verified live in headless Chromium with synthetic admin: 0 API errors, 0 console errors, 0 page errors, 0 horizontal overflow on desktop/tablet/mobile for sampled screens. Missing wildcard `<Route path="*" />`.)*

| Route | Component | Live APIs (2xx) | Defects Found in Source Audit | Status |
|---|---|---|---|---|
| `/admin/home` | `AdminHomePage` | 5 | Hardcoded `dir="rtl"` (`:90`); 30s polling without `document.hidden` pause (`:47`); reads global unscoped `/api/analytics/admin` | PARTIAL |
| `/admin/branches` | `BranchesPage` | 5 | Hardcoded `dir="rtl"`; write flows require authorization | IMPLEMENTED (UNVERIFIED WRITES) |
| `/admin/accounts` | `ManagerAccountsPage` | 7 | Unpaginated table; reads Accounting Core only (blind to BRD desk payments) | PARTIAL |
| `/admin/team` | `TeamManagementPage` | 6 | Unpaginated table; `dir="rtl"` hardcoded | PARTIAL |
| `/admin/approvals` | `ApprovalsPage` | 5 | Lists ONLY expense vouchers — no UI queue for reversals, discounts, or cashbox discrepancies | PARTIAL |
| `/admin/cashbox` | `CashboxPage` | 5 | Branch-scoped only (no teacher cashboxes); blind to BRD payments | PARTIAL |
| `/admin/receipts` | `ReceiptsManagementPage` | 5 | Unpaginated table; hardcoded `dir="rtl"` | PARTIAL |
| `/admin/financial-policy` | `FinancialPolicyPage` | 6 | Also aliased at unlinked `/admin/finances`; hardcoded `dir="rtl"` | PARTIAL |
| `/admin/students` | `StudentsPage` | 5 | Paginated; write operations blocked pending auth | IMPLEMENTED (UNVERIFIED WRITES) |
| `/admin/users` | `AdminUsersPage` | 5 | Paginated; hard-deletes users instead of soft-delete | PARTIAL |
| `/admin/courses` | `CoursesManagementPage` | 6 | Connected to `course-service`; `GET /uploads` shadowed on backend | PARTIAL |
| `/admin/exams` | `ExamsManagementPage` | 6 | Unpaginated table; legacy `exam.routes.ts` unscoped | PARTIAL |
| `/admin/homework` | `HomeworkManagementPage` | 5 | Unpaginated table; `homework.service.ts` notes `PUT`/`DELETE`/questions stub gaps | PARTIAL |
| `/admin/chatbot` | `ChatbotManagementPage` | 5 | **Dead button** `"إدارة قاعدة المعرفة"` (`:98-100`, no `onClick`); no error/empty states; calls unscoped `/api/ai/analytics` | FAIL |
| `/admin/reports` | `ReportsPage` | 5 | Connected to `analytics-service` (unscoped cross-tenant backend) | PARTIAL |
| `/admin/risk` | `RiskDetectionPage` | 5 | **100% hardcoded static AI analysis** (`٦٥٪`, `٤٥٪`, `٣٨٪`, `٧٥٪`, `:105-126`) + **3 dead buttons** (`الملف`, `رسالة`, `ولي الأمر`, `:203-211`) + swallowed errors | FAIL |
| `/admin/subscriptions` | `ManagerSubscriptionsPage` | 6 | Uses native `alert()`/`confirm()` (`:107-169`); BRD unilateral cancel bypasses Accountant approval | PARTIAL |
| `/admin/settings` / `/profile` | `AccountSettingsPage` / `AdminProfilePage` | 6 | `GET /api/users/profile` leaks bcrypt `password` hash on backend | PARTIAL |

### 3.3 Other Role Dashboards (Static Audit — Live Role Testing Blocked Without Authorized Role Accounts)
- **Accountant (`/accountant/*`, 10 routes):** `AccountantReportsPage.tsx:272-280` reads wrong `localStorage.getItem('user')` instead of `'edu-user'` (`isPrimaryManager` always `false`); `CollectionDeskPage.tsx:106` posts to BRD only (disconnected from `CashboxOperationsPage` / `DailyReconciliationPage`); all 7 pages hardcode `dir="rtl"`.
- **Teacher (`/teacher/*`, 14 routes):** `TeacherExamsPage.tsx:735` completed-exam click shows under-development toast (which is invisible due to unmounted `<Toaster />`); no Expense submission UI/route; `/teacher/profile` ignores `TeacherProfilePage`; missing `*` fallback; native `alert()`/`confirm()`.
- **Online Student (`/student/online/*`, 13 routes) & Center Student (`/student/center/*`, 14 routes):** 6 near-duplicate files; `ChatbotPage.tsx:174` uses raw `fetch()` bypassing axios 401 refresh interceptor; `ProtectedRoute.tsx:21` only gates `CENTER_STUDENT` on `financialAccessStatus === 'RESTRICTED'`, omitting `ONLINE_STUDENT`; missing `*` fallback.
- **Parent (`/parent/*`, 8 routes):** Hardcoded `dir="rtl"`; missing `*` fallback; backend `GET /api/analytics/parent` leaks child `password` hash.
- **Global SharedLayout (`SharedLayout.tsx`):** Top-bar global search `<input>` (`:49,291-300`) is **completely dead**; clickable profile `<div>` (`:337-341`) lacks keyboard accessibility; duplicate 30s unread-notification polling alongside `useSmartNavigationCounters.ts:174-178`; `<Toaster />` never mounted anywhere in `App.tsx`/`main.tsx`.

---

## 4. API-by-API Backend Inspection Matrix

| Service | Route Group | Endpoints | Auth MW | Role MW | Tenant Scope | Validation | Rate Limit | Key Findings |
|---|---|---|---|---|---|---|---|---|
| `auth-service` (`4001`) | `/api/auth/*` | 12 | `verifyToken` on 2; cookie on 2 | Body role on login | DB lookup | Zod on 7 | Prod-only (missing on `/logout`, `/refresh-token`, `/me`) | `login()` omits `mustChangePassword`; `acceptInvitation` sets rejected role `PRIMARY_MANAGER`; `resetPassword` doesn't revoke sessions; 500 leaks `detail: error.message`. |
| `user-service` (`4002`) | `/api/users/*` | 19 | `verifyToken` (duplicated) | Mixed MW + controller | Institution (gaps in `GET /`, `POST /`) | Zod on 4 | Global 100/15m (prod) | `GET /profile` leaks bcrypt hash; `GET /` lets Teacher see all institution users; `PUT /users/:id` allows password change without `currentPassword`; physical hard-delete. |
| `user-service` (`4002`) | `/api/manager/*` | 6 | `verifyToken` | `requirePrimaryManager` / `checkRole` | Institution/Branch | Zod/Manual | Global (prod) | Structurally aligned with Phase 1 fixes. |
| `user-service` (`4002`) | `/api/attendance/*` | 9 | `verifyToken` (duplicated) | `checkRole` / controller | Inst+Branch+Rel | Zod on 4 | Global (prod) | N+1 loops in bulk attendance & notifications. |
| `user-service` (`4002`) | `/api/notifications/*` | 5 | `verifyToken` (duplicated) | Controller | **Missing on `POST /`** | Zod on 1 | Global (prod) | Cross-tenant notification injection via `POST /api/notifications`. |
| `user-service` (`4002`) | `/api/accounting/*` | 21 | `verifyToken` + `tenantContext` | Role allowlists | Institution+Branch | Manual/Partial | Global (prod) | Disconnected from BRD; no teacher cashbox owner; rejects `WALLET`; `Math.random()` receipt numbers; `reconcileCashbox` outside `$transaction`. |
| `user-service` (`4002`) | `/api/*` (BRD) | 27+ | `verifyToken` + `tenantContext` (2 public avatar routes) | Role allowlists | Institution+Branch | Manual | Global (prod) | Mounted at BOTH `/api/users` and `/api` (3 routes shadowed); unilateral `POST /manager/payments/:id/cancel`; `Float` money; no idempotency key. |
| `ai-service` (`4003`) | `/api/ai/*` | 14 | `verifyToken` (+ teacher financial gate) | In-handler (`ADMIN`/`TEACHER`) | **NONE on `/analytics`** | Zod on 3 (none on `/validate`) | `aiRateLimiter` + Redis on 3 | `/api/ai/analytics` leaks global cross-tenant chats/names; duplicate `/health` at `:501`; no token/cost cap. |
| `course-service` (`4004`) | `/api/courses/*` | 24 | `verifyToken` + `tenantContext` | `checkRole` + financial gate | Institution | Partial | **NONE mounted** | `GET /uploads` (`:54`) shadowed by `GET /:id` (`:46`); `?token=` accepted globally; Socket.IO skips DB account-state & `isPrimaryManager`. |
| `course-service` (`4004`) | `/api/assessments/*` | 20 | `verifyToken` (**no `tenantContext`**) | `checkRole` + financial gate | Controller-checked | Partial | **NONE** | Teacher-scoped financial gate verified (`phase1_assessment_access.test.ts`). |
| `course-service` (`4004`) | `/api/exams/*`, `/api/homework/*` | 18 | `verifyToken` (**no `tenantContext`**) | `checkRole` on mutations | **NONE for ADMIN/PARENT/ACCOUNTANT** | Partial | **NONE** | **CRITICAL:** Cross-tenant leakage + `getExamsByCourse` leaks `correctAnswer` & `solutionSteps` to students. |
| `course-service` (`4004`) | `/api/questions/*` | 5 | `verifyToken` (**no `checkRole` MW**) | Controller | **NONE for ADMIN** | Zod (no max cap) | **NONE** | Any ADMIN edits/deletes cross-tenant questions; unbounded `limit` & batch size. |
| `course-service` (`4004`) | `/api/upload/*`, `/uploads` | 5 + static | `verifyToken` (static **public**) | `checkRole` on request-url | Owner check | MIME only (no magic bytes) | 20/1h on request-url | **HIGH:** Untrusted `originalname` ext + unauthenticated `/uploads` = Stored XSS risk. |
| `course-service` (`4004`) | `/api/payments/*` | 4 | `verifyToken` (webhook public) | None | **NONE on `courseId`** | Minimal | **NONE** | **CRITICAL:** Empty-secret Paymob/Fawry forgery; unauthenticated `FAILED` overwrite; broken Stripe `rawBody`. |
| `analytics-service` (`4005`) | `/api/analytics/*` | 12 | `verifyToken` + `tenantContext` (webhook public) | `checkRole` (**no `isPrimaryManager`**) | **NONE across 7 endpoints** | None | 200/15m (prod) | **CRITICAL:** Global cross-tenant analytics/reports + raw bcrypt `password` hash leaked in `getStudentReport` & `getParentAnalytics`; broken Stripe `rawBody`. |

---

## 5. Module-by-Module Functional Assessment

| # | Module | Classification | Summary of Actual State |
|---|---|---|---|
| A | Institution & Branch Management | **Implemented (Unverified Writes)** | Models, tenant context, and Primary Manager branch CRUD exist; live read verified (`/admin/branches` 200). |
| B | User & Team Management | **Partially Implemented** | Provisioning & forced password change exist, but `acceptInvitation` creates un-loginable `PRIMARY_MANAGER` role, `GET /profile` leaks password hash, and hard-delete violates soft-delete invariant. |
| C | Students | **Partially Implemented** | Teacher-owned student & parent linking exist, but `GET /api/users` leaks all institution users to `TEACHER` and `createUser` lacks tenant checks on `existingParent`/`centerGroupId`. |
| D | Courses & Educational Content | **Partially Implemented** | Course/lesson/HLS/video-ticket & teacher-scoped financial gate work; `GET /uploads` shadowed; video tickets accepted across other services; `/uploads` unauthenticated. |
| E | Exams & Assessments | **Partially Implemented** | Unified `Assessment` engine + external exams + financial gate verified; legacy `Exam` endpoints have critical cross-tenant & answer-leakage flaws. |
| F | Homework | **Partially Implemented** | Coexisting legacy `Homework` and unified `ASSIGNMENT`; legacy routes lack `tenantContextMiddleware`; frontend `homework.service.ts` flags unimplemented/stubbed endpoints. |
| G | Chatbot & AI | **Partially Implemented** | OpenRouter streaming, math solver, and teacher-scoped AI financial gate verified; `/api/ai/analytics` has zero tenant isolation and heuristic/hardcoded keywords; no cost/token budget caps; `/admin/chatbot` has a dead button. |
| H | Financial System | **Broken / Contradictory** | 3 disconnected systems; BRD Collection Desk payments never hit Cashbox/Accounting reports; 10 of 14 business decisions contradicted (see Section 7). |
| I | Cashbox & Approvals | **Partially Implemented / Broken** | Branch-only cashboxes (no teacher owner); `ApprovalsPage` only handles expenses; `onReversalRequested` notifies `PRIMARY_MANAGER` instead of `ACCOUNTANT`. |
| J | Reports & Analytics | **Broken (Security & Data)** | `analytics-service` has zero tenant isolation, leaks password hashes, reads only legacy `Payment`, uses server local time instead of `Africa/Cairo`; `/admin/risk` has hardcoded AI text. |
| K | Notifications & Messaging | **Partially Implemented** | Real DB notifications & smart counters work, but `POST /api/notifications` allows cross-tenant injection, `user-service` lacks Socket.IO, polling is duplicated, and reversal alerts go to wrong role. |
| L | File & Media Management | **Partially Implemented** | Avatar upload (magic/binary decode + regex guard) and PDF receipts (SHA-256 + path guard) are strong; `course-service` `/uploads` static serving & extension handling are insecure. |

---

## 6. Role and Permission Matrix

| Capability | Primary Manager (`ADMIN` + `isPrimaryManager`) | Non-Primary `ADMIN` | `ACCOUNTANT` | `TEACHER` | `ONLINE_STUDENT` | `CENTER_STUDENT` | `PARENT` |
|---|---|---|---|---|---|---|---|
| Frontend Dashboard Route | `/admin/*` | `/admin/*` (same UI as Primary Manager!) | `/accountant/*` | `/teacher/*` | `/student/online/*` | `/student/center/*` | `/parent/*` |
| Branch & Team CRUD | Allowed (`requirePrimaryManager`) | Denied (user-service) | Denied | Denied | Denied | Denied | Denied |
| Pricing & Discounts | Allowed (Accounting + BRD) | Denied | Denied (Phase 1 fixed) | Read own | Denied | Denied | Denied |
| Record Collection | Accounting Core: Allowed; BRD: Denied | Accounting Core: Allowed | Allowed (both, branch-scoped) | Denied | Denied | Denied | Denied |
| Request Reversal | Accounting: Allowed; BRD: **Unilateral Cancel** | Denied | Denied | Denied | Denied | Denied | Denied |
| Approve Reversal | Denied (anti-self-approval) | Denied | Allowed (Accounting Core only) | Denied | Denied | Denied | Denied |
| Submit Expense | Allowed | Allowed | Allowed | Backend Allowed (**No UI / No GET**) | Denied | Denied | Denied |
| Analytics (`/api/analytics/admin`) | Allowed (**unscoped**) | **Allowed (missing `isPrimaryManager`)** | Denied | `/risk`, `/ai-stats` (**unscoped**) | Self | Self | Children (**leaks hash**) |
| Financial Access Gate (Frontend) | Exempt | Exempt | Exempt | Exempt | **Bypassed in `ProtectedRoute.tsx:21`** | Enforced (broken clear loop) | Exempt |
| Financial Access Gate (Backend) | Exempt | Exempt | Exempt | Exempt | Enforced (teacher-scoped) | Enforced (teacher-scoped) | Exempt |

---

## 7. Financial Architecture Assessment (vs. 14 Business Decisions)

| # | Approved Business Decision | Actual Code Status | Contradiction / Evidence |
|---|---|---|---|
| 1 | Institutional Accounting Core + BRD = ONE authoritative ledger | **CONTRADICTED** | `brdSubscription.service.ts:723-974` and `collections.controller.ts:25-470` write to completely separate tables. `CollectionDeskPage` payments never reach `Cashbox` or Accounting Core reports. `packages/shared/src/accounting/*` (15 files) is dead code. |
| 2 | Simple daily teacher workflow | **PARTIAL** | Clean BRD teacher screens exist, but teachers have no expense UI and cannot see Accounting Core collections. |
| 3 | Accountant acts as cashier | **PARTIAL** | Enforced in BRD, but Accounting Core (`accounting.routes.ts:56`) also lets `PRIMARY_MANAGER`/`ADMIN` collect directly. |
| 4 | No artificial ceiling on teacher collections | **ALIGNED** | No cap exists in code. |
| 5 | Independent cashbox per teacher | **CONTRADICTED** | `schema.prisma:919-947` (`Cashbox`) has **no `ownerTeacherId` column**; `cashbox.controller.ts` is strictly branch-scoped. |
| 6 | Monthly full-payment model | **CONTRADICTED** | BRD enforces full-month (`brdSubscription.service.ts:849-854`), while Accounting Core (`collections.controller.ts:288-348`) still performs partial FIFO allocations. |
| 7 | Unified grade/group pricing + Manager conflict resolution | **PARTIAL / CONTRADICTED** | Conflict detection exists only in `createStudentAgreement` (`pricing.controller.ts:221-288`); `TeacherGradePricing` (`Float`) and `GroupPricingAgreement` (`Decimal`) remain separate tables. |
| 8 | Historical BRD collections settled externally | **MISSING** | No schema flag, migration, or settlement logic exists. |
| 9 | `WALLET` mapped to `OTHER` with metadata | **CONTRADICTED** | `collections.controller.ts:116,148-155` hard-rejects `WALLET` (`400 INVALID_TENDER_METHOD`), while BRD accepts raw `'WALLET'`. |
| 10 | Manager requests reversal, Accountant approves, no self-approval | **CONTRADICTED + BUG** | Accounting Core enforces it, but `onReversalRequested` (`notificationEvent.service.ts:366-378`) notifies `PRIMARY_MANAGER` instead of `ACCOUNTANT`, no approval UI exists, and BRD `POST /manager/payments/:id/cancel` allows unilateral cancellation. |
| 11 | Distinct cashbox owner vs operator | **CONTRADICTED** | `Cashbox` has only `assignedCashierId` (operator), no owner column. |
| 12 | Teachers submit expenses, cannot approve/disburse | **PARTIAL** | Backend `POST /expenses` allows `TEACHER`, but `GET /expenses` excludes `TEACHER` and `TeacherDashboard` has no expense UI. |
| 13 | Preserve Legacy `Payment` & gateway adapters | **ALIGNED** | Preserved in `schema.prisma:420-444` and `course-service` / `analytics-service` (though webhooks have Critical security bugs). |
| 14 | Decimal precision, idempotency, transactions, reconciliation | **CONTRADICTED** | 13 monetary `Float` columns; `Number()` float arithmetic in Accounting Core; non-transactional idempotency check in `collections.controller.ts:59-71`; no idempotency in BRD; `Math.random()` receipt numbers; `reconcileCashbox` not in `$transaction`; UTC dates instead of `Africa/Cairo`. |

---

## 8. Database Integrity & Data Safety Assessment

**Live Read-Only Verification (`ox_digital_disposable_verify` on `127.0.0.1:5435`):** `64` tables, `32` enums, `156` foreign keys, `240` indexes, `1` synthetic admin user, `1` institution, `1` branch (100% preserved).

1. **BLOCKER — Fatal Migration Ordering Conflict:** `packages/database/prisma/migrations/20261105_monthly_fee_access_control/migration.sql:14-17,116` alters and references `"StudentObligation"` before `20261106_institutional_accounting_core/migration.sql:226-241` creates it. Fresh `prisma migrate deploy` fails.
2. **Schema-vs-Migration Drift:** `FinancialAccessStatus` enum in `20261105` has only `('ACTIVE','RESTRICTED')`; no migration adds `'GRACE_PERIOD'` or `'LOCKED'` defined in `schema.prisma:1607-1612`. Default drift on `isMonthlyFee` (`true` vs `false`) and `obligationType` (`MONTHLY_FEE` vs `TERM_FEE`).
3. **Silent FK Downgrade:** `20261106` dropped `ON DELETE RESTRICT` institution FKs created in `20261102` and recreated them as `ON DELETE SET NULL`.
4. **Monetary Precision (`Float`):** 13 monetary columns (all 10 BRD money fields + `Course.price`, `Payment.amount`, `DailyPlatformStats.revenue`) use `DOUBLE PRECISION` instead of `@db.Decimal(12, 2)`.
5. **High-Risk Cascading Deletes:** `Course.teacher`, `StudentMonthlySubscription.student`, `StudentAuditLog.student`, and `MonthlyFeePolicy.branch` use `onDelete: Cascade` (wipes academic/financial/audit history).
6. **Missing Foreign Keys & Indexes:** BRD models (`StudentMonthlySubscription`, `SubscriptionPayment`, `BranchSequentialReceipt`, `BranchReceiptCounter`) store raw `branchId` strings without `@relation` to `Branch`. Hot tables (`Assessment`, `Exam`, `Homework`, `User.role/deletedAt`, `ChatSession`, `ChatMessage`, and 12 accounting `branchId` columns) lack indexes.
7. **RLS Coverage Gap:** Only the original 27 tables have RLS enabled (`20261001_enable_rls`); all 37 tables added later (including all accounting & BRD tables) have RLS disabled.
8. **Raw SQL & N+1:** 2 `$queryRawUnsafe` calls in `monthlyFeeRestriction.scheduler.ts:38,88` use a hardcoded numeric advisory lock key (not SQLi-exploitable, replace with `$queryRaw`). Confirmed N+1 loops in `riskEngine.job.ts:74-78`, `attendance.controller.ts:691-748`, `brdDailyLock.scheduler.ts:104-118`, `monthlyFeeAccessControl.service.ts:449-472`, `collections.controller.ts:272-311,965-968`, `brdSubscription.service.ts:781-1020`.

---

## 9. Security Findings Summary

| ID | Severity | Title | Location | Requires Schema/Arch Change? |
|---|---|---|---|---|
| SEC-01 | **CRITICAL** | Cross-tenant data leakage & bcrypt password hash exposure in `analytics-service` | `services/analytics-service/src/controllers/analytics.controller.ts:6-754` | No |
| SEC-02 | **CRITICAL** | Cross-tenant leakage in `exam`/`homework` & student exam-answer exposure | `services/course-service/src/controllers/exam.controller.ts:9-160`, `homework.controller.ts:140-160` | No |
| SEC-03 | **CRITICAL** | Payment webhook forgery (Paymob/Fawry), unauth `FAILED` overwrite, broken Stripe `rawBody`, cross-tenant `courseId` | `course-service/.../payment/{paymob,fawry}.provider.ts`, `payment.controller.ts:23-151`, `analytics-service/src/index.ts:19` | No |
| SEC-04 | **HIGH** | 4-hour `?token=` video-stream JWT accepted as full API Bearer token in 3 services | `course-service/.../videoToken.service.ts:19-32`; `{auth,user,analytics}-service/.../auth.middleware.ts` | Minor Arch (dedicated secret / shared MW) |
| SEC-05 | **HIGH** | Unauthenticated `/uploads` static hosting + Stored XSS via untrusted `originalname` extension | `course-service/src/index.ts:35-39`, `upload.middleware.ts:18-39` | No |
| SEC-06 | **HIGH** | Raw bcrypt password hash returned by `GET /api/users/profile` | `services/user-service/src/routes/user.routes.ts:53-71` | No |
| SEC-07 | **HIGH** | Cross-tenant leaks in `/api/ai/analytics`, `question.controller.ts`, `POST /api/notifications`, `GET/POST /api/users` | `ai-service/src/index.ts:298-370`, `question.controller.ts:76-171`, `notification.controller.ts:144-169`, `user.controller.ts:143-494` | Minor (`QuestionBank` tenant scope) |
| SEC-08 | **HIGH** | `login()` omits `mustChangePassword` from JWT; Socket.IO skips DB account-state & `isPrimaryManager` | `auth.controller.ts:120-131`, `course-service/src/index.ts:72-122` | No |
| SEC-09 | **HIGH** | `acceptInvitation` sets rejected `PRIMARY_MANAGER` role + TOCTOU race outside `$transaction` | `auth.controller.ts:664-755` vs `:69-91` | No |
| SEC-10 | **HIGH** | `resetPassword` does not revoke active refresh tokens or check `deletedAt`; `PUT /users/:id` allows password change without `currentPassword` | `auth.controller.ts:340-376`, `user.controller.ts:669-671` | Yes (`tokenVersion`/`passwordChangedAt`) |
| SEC-11 | **MEDIUM** | Missing rate limits (`course-service` unmounted, `/logout`, `/refresh-token`, `/payments/*`); in-memory store | `course-service/src/index.ts`, `auth.routes.ts:29-31` | Minor Arch (Redis store) |
| SEC-12 | **MEDIUM** | Internal error message disclosure (`error.message`) in 500 responses across all services | `auth.controller.ts:170`, `user/analytics/ai/course` controllers | No |
| SEC-13 | **MEDIUM** | Global `?token=` JWT acceptance in `course-service` | `course-service/src/middlewares/auth.middleware.ts:24` | No |
| SEC-14 | **MEDIUM** | `assertBranchAccess` fails open when `branchId` is null; no-op `requireOwnership` | `packages/shared/src/tenant/tenantContext.ts:143-165`, `middleware.ts:38-42` | No |
| SEC-15 | **MEDIUM** | HTML injection in password reset / verification emails | `auth-service/src/services/email.service.ts:85,107` | No |
| SEC-16 | **MEDIUM** | Unbounded pagination `limit` & batch array DoS in `question.controller.ts` | `course-service/src/controllers/question.controller.ts:85,184` | No |
| SEC-17 | **MEDIUM** | Physical hard-delete of `User`/`Course`/`Assessment` violates soft-delete invariant | `user-service/src/controllers/user.controller.ts:837-912` | No |
| SEC-18 | **LOW** | Access token stored in `localStorage` (XSS exposure); `clearCookie` omits flags; redundant double `verifyToken` DB lookups; Pino logger has no `redact` config | `AuthContext.tsx:153`, `auth.controller.ts:233`, route files, `packages/shared/src/logger.ts` | Minor |

*(Live verified positives: Helmet `nosniff`/`SAMEORIGIN`/CSP active and `X-Powered-By` disabled on all 5 services; CORS rejects unauthorized origins with `403`; malformed JSON returns clean `400` with zero stack traces.)*

---

## 10. Integration & Service Reliability Assessment

- **Frontend → Backend Routing (`vite.config.ts`):** All 5 microservices cleanly routed over `127.0.0.1` (`/api/auth` → 4001, `/api/ai` → 4003, `/api/{courses,homework,exams,questions,assessments,upload,payments}` + `/socket.io` + `/uploads` → 4004, `/api/analytics` → 4005, `/api` → 4002).
- **Auth Token Refresh Race (`api.ts:94-122`):** Concurrent 401s trigger parallel `/api/auth/refresh-token` calls without a mutex/queue; `authApi` itself lacks the refresh interceptor; unguarded `JSON.parse(userStr)` in catch block.
- **Socket.IO Fragmentation:** Only `course-service` hosts Socket.IO; `user-service` has no push channel (financial/BRD notifications rely on polling).
- **Redis & PostgreSQL:** Both isolated containers (`127.0.0.1:5435`, `127.0.0.1:6385`) healthy and connected. Note: `DISABLE_REDIS=true` in production skips startup throw then fails at runtime on logout/refresh.
- **External Dependencies:** `OpenRouter` key not configured locally (`openRouterConfigured: false`, graceful degraded health); `SendGrid`, `Paymob`, `Fawry`, `Stripe`, and `R2` not invoked during audit.

---

## 11. Startup, Docker & Local Environment Assessment

- **`start server.bat` (Verified PASS for Local Dev):** Resolves `%~dp0` from external working directories (`C:\Windows\Temp`), checks Node/npm/Docker/`node_modules`/6 `.env` files, starts isolated `ox-digital-verify-postgres` & `ox-digital-verify-redis` if stopped (never deletes/recreates), skips healthy running services without duplicates, aborts safely on unrelated port conflicts, binds strictly to `127.0.0.1`, and prints `LOCAL DEVELOPMENT ONLY - NOT PUBLICLY ACCESSIBLE`.
- **Gap — No Matching Stop Script:** `stop.bat` targets abandoned `MathPlatform_*` windows (`start.bat`), and `stop_server.bat` stops production Docker (`docker-compose.production.yml`). Neither stops local `start server.bat` windows.
- **Docker Compose Risks (Production/Staging/Dev files):** `docker-compose.production.yml` runs unauthenticated Redis, lacks healthchecks on all 5 microservices, omits `extra_hosts` on `auth-service`/`analytics-service`, and runs `apk add python3` on every `pg-backup` start. `docker-compose.isolated-dev.override.yml` attaches isolated dev containers to external production `ox-digital-network`. `docker-compose.yml` exposes services on `0.0.0.0` with default password `password`.

---

## 12. Automated Test Inventory & Execution Ledger

**Discovered Test Files:** `246` total (`99 SAFE` pure unit/mocked; `147 UNSAFE/BLOCKED` live DB/Redis/HTTP/browser). `0` tests exist in `analytics-service`, `packages/shared`, and `packages/database`.

| Test ID | Feature / Component | Execution Method | Expected | Actual | Status | Severity |
|---|---|---|---|---|---|---|
| T-01 | TypeScript check (`user`, `ai`, `course`, `analytics`, `frontend`) | `tsc --noEmit` | Exit 0 on all 5 | Exit 0 on all 5 | **PASS** | — |
| T-02 | Phase 1 Financial Security (`user-service`) | `vitest run test/phase1_financial_security.test.ts` | 7/7 pass | 7/7 pass (`exit 0`) | **PASS** | — |
| T-03 | Phase 1 Teacher-Scoped & Assessment Access (`course-service`) | `vitest run phase1_teacher_scoped_access.test.ts phase1_assessment_access.test.ts` | 8/8 pass | 8/8 pass (`exit 0`) | **PASS** | — |
| T-04 | Phase 1 AI Financial Gate (`ai-service`) | `vitest run test/phase1_ai_access.test.ts` | 4/4 pass | 4/4 pass (`exit 0`) | **PASS** | — |
| T-05 | Phase 1 Financial UI Remediation (`apps/frontend`) | `vitest run src/app/test/Phase1FinancialUiRemediation.test.tsx` | 4/4 pass | 4/4 pass (`exit 0`) | **PASS** | — |
| T-06 | Live Security Headers & CORS Reject (5 services) | `fetch` with `Origin: http://evil-origin.invalid` | 403, no ACAO, Helmet headers | 5/5 returned 403 + `nosniff`/`SAMEORIGIN`/CSP | **PASS** | — |
| T-07 | Live Negative Auth & Malformed JSON (12 probes) | `fetch` unauth/invalid JWT/malformed JSON | 401/400, 0 stack traces | 10/10 returned 401, malformed JSON 400, 0 stacks | **PASS** | — |
| T-08 | Live Public Routes & Unauth/Role Guards (17 routes) | Puppeteer Chromium on `127.0.0.1:5173` | Clean render / redirect to `/login` or `/unauthorized` | 17/17 behaved as expected, 0 errors | **PASS** | — |
| T-09 | Live Admin Login + 18 Admin Routes + Logout | Puppeteer Chromium (`local.admin@ox-verify.invalid`) | Login 200, 18 routes 0 errors, logout 200, refresh 401 | Login 200, 18/18 routes 0 API/console errors, logout 200, refresh 401 | **PASS** | — |
| T-10 | Live Responsive Check (5 screens × 3 viewports) | Puppeteer `1366x850`, `768x1024`, `390x844` | 0 horizontal overflow, `dir="rtl"` | 15/15 `overflowX: false`, `dir="rtl"` | **PASS** | — |
| T-11 | `start server.bat` Idempotency from `C:\Windows\Temp` | `& "start server.bat" --no-browser --no-pause` | Exit 0, skips running services, 6/6 HTTP 200 | Exit 0, 6/6 skipped cleanly, 6/6 HTTP 200 | **PASS** | — |
| T-12 | State-Changing E2E Flows (CRUD, Collections, Reversals, Roles) | Blocked by Read-Only Gate | Requires synthetic records/writes | Not executed | **BLOCKED** | — |
| T-13 | 147 DB/Live-Mutating Repo Test Scripts | Blocked by Read-Only Gate | Would mutate/seed/truncate DB | Not executed | **BLOCKED** | — |

---

## 13. Performance & User Experience Findings

1. **Invisible User Feedback (HIGH UX):** `<Toaster />` (`sonner`) is never mounted — every success/error/info toast in 19 files is silently dropped.
2. **Broken English LTR Mode (HIGH UX):** 60+ pages hardcode `dir="rtl"`, overriding `LanguageContext` LTR switching; 1,861/3,533 (52.7%) English dictionary entries contain garbled Arabic/English text.
3. **Unpaginated Tables (MEDIUM Perf):** 22 of 25 `<table>` pages lack pagination (`ReceiptsManagementPage`, `AccountantHomePage`, `ExamsManagementPage`, `HomeworkManagementPage`, `ManagerAccountsPage`, `TeamManagementPage`, `TeacherAttendancePage`, `TeacherIncomePage`, `StudentSubscriptionsPage`, `ResultsPage`).
4. **Excessive Polling (MEDIUM Perf):** Duplicate 30s unread-notification polling (`SharedLayout.tsx:66-77` + `useSmartNavigationCounters.ts:174-178`); `AdminHomePage.tsx:47` polls `/api/analytics` every 30s without pausing when tab is hidden.
5. **N+1 Backend Queries (MEDIUM Perf):** 7 confirmed N+1 query loops across `riskEngine.job.ts`, `attendance.controller.ts`, `brdDailyLock.scheduler.ts`, `monthlyFeeAccessControl.service.ts`, `collections.controller.ts`, `brdSubscription.service.ts`, `course.controller.ts`.
6. **Accessibility & Consistency (LOW-MEDIUM UX):** 45 native `alert()`/`confirm()` dialogs; clickable `<div>`s without `role="button"`/`tabIndex`/`onKeyDown`; hardcoded `bg-white dark:bg-gray-800` bypassing colored dark themes (`blue`, `green`, `purple`, `warm-orange`); missing `*` fallback routes inside 5 dashboards.

---

## 14. Missing & Incomplete Features

- Unified financial ledger connecting BRD `CollectionDeskPage` to `Cashbox` and Accounting Core reports.
- Teacher-owned independent cashboxes (`Cashbox.ownerTeacherId`).
- External settlement representation for historical BRD collections.
- `WALLET` → `OTHER` (+ metadata) payment method mapping in Accounting Core.
- UI approval queue for reversal requests, cashbox discrepancies, and discounts (`ApprovalsPage.tsx` handles expenses only).
- Teacher Expense submission UI & `GET /api/accounting/expenses` teacher visibility.
- Functional global search in `SharedLayout.tsx`.
- Real AI risk analysis & student action handlers on `/admin/risk`; knowledge-base handler on `/admin/chatbot`.
- Completed exam results viewer in `TeacherExamsPage.tsx:735`.
- Matching local stop script for `start server.bat`.
- Automated test suites for `analytics-service`, `packages/shared`, `packages/database`, and fresh `prisma migrate deploy` CI check.

---

## 15. Contradictions Between Requirements and Implementation

1. **One Authoritative Ledger vs. Two Disconnected Ledgers** (`brdSubscription.service.ts` vs `collections.controller.ts`).
2. **Teacher-Owned Independent Cashboxes vs. Branch-Only Cashboxes** (`schema.prisma:919-947`).
3. **Full Monthly Payment vs. Accounting Core Partial FIFO Allocations** (`collections.controller.ts:288-348`).
4. **Manager-Requested / Accountant-Approved Reversals vs. Unilateral BRD Cancellation** (`brdSubscription.service.ts:979-1054`) and misrouted reversal notification (`notificationEvent.service.ts:366-378`).
5. **WALLET → OTHER Mapping vs. Hard 400 Rejection** (`collections.controller.ts:116,148-155`).
6. **Decimal Monetary Precision vs. 13 `Float` Money Columns** (`schema.prisma:1752-1857`).
7. **Cairo Timezone (`Africa/Cairo`) vs. UTC/Server Local Time** in Accounting Core & `analytics-service`.
8. **Soft-Delete Data Preservation vs. Physical Hard-Delete** (`user.controller.ts:837-912`).
9. **Teacher-Scoped Access for Both Student Types vs. `CENTER_STUDENT`-Only Frontend Guard** (`ProtectedRoute.tsx:21`).
10. **Primary Manager Invitation Flow vs. Login Role Rejection** (`acceptInvitation` sets `PRIMARY_MANAGER`; `login()` rejects it).

---

## 16. Blocked Tests Requiring Explicit User Authorization

Per Section 14 (Mandatory Authorization Gate for Write Operations), the following functional tests were **NOT executed** and require explicit approval before running:

1. **Multi-Role Live E2E Verification (`ACCOUNTANT`, `TEACHER`, `ONLINE_STUDENT`, `CENTER_STUDENT`, `PARENT`):**
   - *Needed:* Create 5 synthetic local accounts (`*@ox-verify.invalid`) in `ox_digital_disposable_verify` (`User`, `StudentTeacher`, `ParentStudent` tables).
   - *Reversible:* Yes (isolated by `@ox-verify.invalid` domain & synthetic `OX-LOCAL-VERIFY` institution).
2. **End-to-End Business & Financial Mutation Tests:**
   - *Needed:* Create synthetic course, lesson, assessment, homework, pricing agreement, obligation, collection, receipt, expense voucher, and reversal request in `ox_digital_disposable_verify` (`Course`, `Assessment`, `Cashbox`, `Collection`, `ExpenseVoucher`, `SubscriptionPayment` tables).
   - *Reversible:* Yes (disposable local DB only; never touches production or sibling projects).
3. **Fresh Migration Replay Test:**
   - *Needed:* Verify repaired migration chain against a temporary empty database on `127.0.0.1:5435` (only after Phase 2 schema/migration remediation is authorized).

---

## 17. Prioritized Remediation Roadmap

### Priority 0 — Immediate Critical Security & Auth Patching (No Schema Change Required)
1. Scope all 7 `analytics-service` endpoints by `req.tenantContext.institutionId`, enforce `isPrimaryManager`, and strip `password` hashes from `getStudentReport`, `getParentAnalytics`, and `GET /api/users/profile`.
2. Mount `tenantContextMiddleware` on `exam.routes.ts` & `homework.routes.ts`, fix `whereClause`, strip `examAccessCode`/`allowedIps`, and call `sanitizeQuestionsForStudent` in `getExamsByCourse`.
3. Harden payment webhooks (fail-closed secrets, `timingSafeEqual`, no `FAILED` overwrite on bad signature, `express.raw` before `express.json` for Stripe, tenant check on `courseId`).
4. Separate `VIDEO_TOKEN_SECRET` (or reject `purpose === 'video-stream'` in all services' `verifyToken`), restrict `?token=` to stream/HLS routes, and enforce `verifyAuthoritativeAccountState` + `isPrimaryManager` in Socket.IO.
5. Secure `/uploads` in `course-service` (magic-byte validation, safe extensions, disallow HTML/SVG, authenticated download for private files).
6. Fix cross-tenant leaks in `/api/ai/analytics`, `question.controller.ts`, `POST /api/notifications`, `GET/POST /api/users`; fix `acceptInvitation` role (`ADMIN` + `isPrimaryManager: true`) and `login()` `mustChangePassword` claim; block password change in `PUT /users/:id` without `currentPassword`.

### Priority 1 — Frontend Critical UX & Auth Fixes (No Schema Change Required)
1. Mount `<Toaster />` in `App.tsx`; fix `FinancialRestrictedPage` redirect loop (`updateUser`); fix `AccountantReportsPage` `localStorage` key (`edu-user`); add `ONLINE_STUDENT` to `ProtectedRoute` financial gate; add concurrent refresh-token mutex in `api.ts` + startup `checkAuth()`.
2. Remove hardcoded AI stats & dead buttons on `/admin/risk`, `/admin/chatbot`, and `SharedLayout` search; fix `onReversalRequested` recipient to `ACCOUNTANT`; fix shadowed `GET /api/courses/uploads`.

### Priority 2 — Phase 2 Database & Unified Financial Architecture (Requires Schema/Migration Approval)
1. Repair migration ordering (`20261105` vs `20261106`), add missing `GRACE_PERIOD`/`LOCKED` enum values, convert 13 monetary `Float` columns to `Decimal(12, 2)`, add `Cashbox.ownerTeacherId`, add `User.tokenVersion`/`passwordChangedAt`, add missing FKs/indexes, and extend RLS to all 64 tables.
2. Unify BRD `CollectionDeskPage` into Accounting Core ledger, map `WALLET` → `OTHER` (+ metadata), remove unilateral BRD cancellation, mark historical BRD payments as externally settled, enforce Cairo timezone & transactional idempotency/reconciliation.

### Priority 3 — Quality, Tests, Localization & Cleanup
1. Clean 1,861 corrupted English dictionary entries and replace hardcoded `dir="rtl"` with dynamic `isRtl ? 'rtl' : 'ltr'`.
2. Add tests for `analytics-service`, `packages/shared`, `packages/database`, and payment webhooks; add pagination to 22 tables; create a matching `stop_local.bat` for `start server.bat`; archive root clutter and remove unused dependencies.

---

## 18. Overall Readiness Assessment & Baseline Integrity

- **Local Development Environment:** **OPERATIONAL** (strictly loopback `127.0.0.1`, all 6 HTTP services + isolated Postgres/Redis running cleanly, `start server.bat` verified).
- **Security & Multi-Tenant Readiness:** **BLOCKED** (3 CRITICAL, 7 HIGH findings must be remediated before any multi-tenant or external exposure).
- **Financial Architecture Readiness:** **INCOMPLETE / SPLIT-BRAIN** (Phase 2 schema + ledger unification required).
- **Database Migration Readiness:** **BLOCKED** (fresh `prisma migrate deploy` fails on `20261105` vs `20261106`).
- **Source & Data Integrity During This Audit:** **100% PRESERVED** — zero application source files modified, zero DB writes, zero Git mutations, zero access to production or sibling projects.
