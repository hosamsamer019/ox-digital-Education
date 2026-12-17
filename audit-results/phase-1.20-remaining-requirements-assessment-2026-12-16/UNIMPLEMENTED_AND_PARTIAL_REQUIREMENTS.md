# Phase 1.20 — Unimplemented, Partial & Broken Requirements Inventory

## A. Non-Financial Broken / Dead UI & Route Defects (9 items — Verified in Live Source)

| ID | Source | Purpose / Defect | Status | Affected File | Dependencies / Risk | Authorized? |
|---|---|---|---|---|---|---|
| **NF-01** | `AUDIT_REPORT.md` | `<Toaster />` (`sonner`) never mounted; toasts across 19+ pages silently dropped | **PARTIALLY IMPLEMENTED** (broken) | `apps/frontend/src/app/App.tsx`, `main.tsx` | None / High UX impact (users miss error & success feedback) | Requires approval |
| **NF-02** | `AUDIT_REPORT.md` | `GET /api/courses/uploads` at line 85 shadowed by `GET /api/courses/:id` at line 77 | **PARTIALLY IMPLEMENTED** (broken) | `services/course-service/src/routes/course.routes.ts:77,85` | None / Medium functional bug | Requires approval |
| **NF-03** | `AUDIT_REPORT.md` | `FinancialRestrictedPage` mutates `localStorage('edu-user')` without calling `AuthContext.updateUser()`, causing redirect loop | **PARTIALLY IMPLEMENTED** (broken) | `apps/frontend/src/app/components/auth/FinancialRestrictedPage.tsx:60-64` | None / High student lockout UX bug | Requires approval |
| **NF-04** | `AUDIT_REPORT.md` | `AccountantReportsPage` reads `localStorage.getItem('user')` instead of `'edu-user'` | **PARTIALLY IMPLEMENTED** (broken) | `apps/frontend/src/app/components/accountant/AccountantReportsPage.tsx:272` | None / Medium report identity bug | Requires approval |
| **NF-05** | `AUDIT_REPORT.md` | `ProtectedRoute` financial restriction check only checks `CENTER_STUDENT`, omitting `ONLINE_STUDENT` | **PARTIALLY IMPLEMENTED** | `apps/frontend/src/app/components/auth/ProtectedRoute.tsx:21` | None / Medium policy consistency gap | Requires approval |
| **NF-06** | `AUDIT_REPORT.md` | `/admin/risk` renders hardcoded static Arabic percentages (`٦٥٪`, `٧٥٪`) & 3 dead buttons (`الملف`, `رسالة`, `ولي الأمر`) | **PARTIALLY IMPLEMENTED** (mock/dead) | `apps/frontend/src/app/components/admin/RiskDetectionPage.tsx:108,118,203-211` | `analytics-service` risk API / Low-Medium UX | Requires approval |
| **NF-07** | `AUDIT_REPORT.md` | `/admin/chatbot` `"إدارة قاعدة المعرفة"` button has no `onClick` handler | **PARTIALLY IMPLEMENTED** (dead UI) | `apps/frontend/src/app/components/admin/ChatbotManagementPage.tsx:99` | AI service KB API / Low UX | Requires approval |
| **NF-08** | `AUDIT_REPORT.md` | Global header search input (`searchQuery`) not wired to any search/filter | **NOT IMPLEMENTED** (UI-only) | `apps/frontend/src/app/components/shared/SharedLayout.tsx:49,293-297` | Cross-module search scope / Low UX | Requires approval |
| **NF-09** | `AUDIT_REPORT.md` | Completed exam report button shows stub `"عرض تقرير النتيجة قيد التطوير"` | **NOT IMPLEMENTED** (stub) | `apps/frontend/src/app/components/teacher/TeacherExamsPage.tsx:735` | `assessment.controller.ts` results endpoint / Medium teacher UX | Requires approval |

## B. Non-Financial Platform, Infra & Quality Gaps (5 items)

| ID | Source | Summary | Status | Affected Area | Authorized? |
|---|---|---|---|---|---|
| **NF-10** | `AUDIT_REPORT.md` | Prisma migration ordering conflict (`20261105` before `20261106` breaks fresh `migrate deploy`) + 37/64 tables lack RLS | **PARTIALLY IMPLEMENTED** | `packages/database/prisma/migrations/` | Requires DB migration approval |
| **NF-11** | `AUDIT_REPORT.md` | No matching local stop script for `start server.bat` | **NOT IMPLEMENTED** | Repo root (`start server.bat` / `stop_server.bat`) | Requires approval |
| **NF-12** | `AUDIT_REPORT.md` | 5 dashboards lack `*` fallback routes; 45 native `alert()`/`confirm()`; 22/25 tables unpaginated; 7 N+1 queries; duplicate 30s polling | **PARTIALLY IMPLEMENTED** | Frontend dashboards & backend controllers | Requires approval |
| **NF-13** | `AUDIT_REPORT.md` | 60+ hardcoded `dir="rtl"` pages breaking English LTR; ~52.7% English dictionary garbled | **PARTIALLY IMPLEMENTED** | `apps/frontend/src/app/contexts/LanguageContext.tsx` & pages | Requires approval |
| **NF-14** | `PRE_VPS_SECURITY_CHECKLIST.md`, `FINAL_COMPREHENSIVE_REQUIREMENTS_TRACEABILITY_MATRIX.md` | `REQ-30` (containerized staging runtime), `REQ-31` (load/concurrency), GitHub CI/CodeQL/Semgrep/Trivy/ZAP, repo clutter (500+ root `.md`, dead `PrimaryManagerDashboard` & `packages/shared/src/accounting/*`) | **NOT IMPLEMENTED** | CI/CD, staging, repo root | Requires approval |

## C. Financial Schema & Accounting Consolidation Items (6 items — **NOT AUTHORIZED**)

| ID | Source | Summary | Status | Affected Area | Authorized? |
|---|---|---|---|---|---|
| **FIN-2A-01** | `PHASE_2A_TECHNICAL_SPEC_FINAL.md` (Item 3) | Add durable `WebhookEvent` idempotency model | **NOT IMPLEMENTED** | `schema.prisma`, `payment.controller.ts` | **NOT AUTHORIZED** |
| **FIN-2A-02** | `PHASE_2A_TECHNICAL_SPEC_FINAL.md` (Item 1) | Normalize `provider` + add `@@unique([provider, providerOrderId])` | **NOT IMPLEMENTED** | `schema.prisma`, `payment.controller.ts` | **NOT AUTHORIZED** |
| **FIN-2A-03** | `PHASE_2A_TECHNICAL_SPEC_FINAL.md` (Item 4) | Add `Payment.course` FK (`onDelete: Restrict`) + index | **NOT IMPLEMENTED** | `schema.prisma`, `payment.controller.ts` | **NOT AUTHORIZED** |
| **FIN-2A-04** | `PHASE_2A_TECHNICAL_SPEC_FINAL.md` (Item 2) | Migrate `Payment.amount` & `Course.price` from `Float` to `Decimal(12,2)` | **NOT IMPLEMENTED** | `schema.prisma`, 4 backend controllers | **NOT AUTHORIZED** |
| **FIN-WF-01** | `OWNER_POLICY_REGISTER.md` (`CLAR-01`), `AUDIT_REPORT.md` | Align `collections.controller.ts` reversal direction (Accountant requests → Primary Manager approves/executes) + expand `ApprovalsPage.tsx` queue (reversals, discounts, cashbox discrepancies) | **PARTIALLY IMPLEMENTED** | `services/user-service/src/controllers/accounting/collections.controller.ts`, `ApprovalsPage.tsx` | **NOT AUTHORIZED** |
| **FIN-WF-02** | `phase-1.14/FINANCIAL_WORKFLOW_AND_AUTHORITY_MATRIX.md` | Resolve executive reporting split (`analytics-service` reads `Payment` only vs `reports.controller.ts` reads `Collection` only) | **PARTIALLY IMPLEMENTED** | `analytics.controller.ts`, `reports.controller.ts` | **NOT AUTHORIZED** |
