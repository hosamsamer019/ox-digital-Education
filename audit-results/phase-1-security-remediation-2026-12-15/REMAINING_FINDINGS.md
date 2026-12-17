# Remaining Findings & Deferred Items (Outside Phase 1 Scope)

The following items from `audit-results/full-audit-2026-12-15/AUDIT_REPORT.md` remain intentionally deferred because they are Medium/Low severity, frontend UX defects, or require separate schema/migration/architecture authorization:

## 1. Environment Variable Configuration (No `.env` Modified in Phase 1)
- **`VIDEO_TOKEN_SECRET`** (`services/course-service/.env`): Required in `NODE_ENV=production` to sign/verify 4-hour video-stream tickets independently of `JWT_SECRET`. (In non-production dev/test, `videoToken.service.ts` safely uses a domain-separated HMAC derivation so tickets still cannot verify against `JWT_SECRET`.)

## 2. Medium & Low Security Items (Deferred to Next Security Polish Cycle)
- **SEC-11 (MEDIUM):** Mount `apiRateLimiter` in `course-service`, add rate limits to `/api/auth/logout`, `/api/auth/refresh-token`, `/api/payments/*`, and migrate rate limiters to Redis store for multi-replica production.
- **SEC-12 (MEDIUM):** Replace remaining direct `error.message` 500 JSON payloads across controllers with `next(error)` -> `globalErrorHandler`.
- **SEC-14 (MEDIUM):** Tighten `assertBranchAccess` in `packages/shared/src/tenant/tenantContext.ts` and remove no-op `requireOwnership`.
- **SEC-15 (MEDIUM):** Escape HTML entities in `name` inside `services/auth-service/src/services/email.service.ts`.
- **SEC-17 (MEDIUM):** Replace physical hard-delete in `user.controller.ts` (`deleteUser`/`bulkDeleteUsers`) with soft-delete (`deletedAt`).
- **SEC-18 (LOW):** Migrate access token storage from `localStorage` to HttpOnly cookie or memory; add `redact` config to Pino logger; pass cookie flags to `res.clearCookie('refreshToken')`.

## 3. Priority 1 Frontend Critical UX Fixes (Not Part of Phase 1 Security Scope)
- Mount `<Toaster />` (`sonner`) in `apps/frontend/src/app/App.tsx`.
- Fix `FinancialRestrictedPage.tsx:59-68` redirect loop (`AuthContext.updateUser`).
- Fix `AccountantReportsPage.tsx:272-280` wrong `localStorage` key (`'user'` -> `'edu-user'`).
- Remove hardcoded AI stats & dead buttons in `/admin/risk`, `/admin/chatbot`, and `SharedLayout.tsx` global search.
- Add concurrent refresh-token mutex in `apps/frontend/src/app/services/api.ts`.
- Fix misrouted `onReversalRequested` notification (`PRIMARY_MANAGER` -> branch `ACCOUNTANT`) and shadowed `GET /api/courses/uploads`.

## 4. Phase 2 Schema, Migration & Unified Financial Architecture (Requires Separate Authorization)
- Repair fatal migration ordering conflict (`20261105_monthly_fee_access_control` vs `20261106_institutional_accounting_core`) and add missing `GRACE_PERIOD`/`LOCKED` enum values.
- Convert 13 monetary `Float` columns to `@db.Decimal(12, 2)`.
- Add `Cashbox.ownerTeacherId` and unify BRD `CollectionDeskPage` payments into Institutional Accounting Core.
- Add `User.tokenVersion` / `passwordChangedAt` if durable DB-backed revocation beyond Redis TTL is desired.
- Extend PostgreSQL RLS to all 37 tables added after `20261001_enable_rls`.
