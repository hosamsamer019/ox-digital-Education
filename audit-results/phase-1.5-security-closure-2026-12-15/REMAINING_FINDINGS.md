# Remaining Findings & Deferred Items (Post Phase 1.5)

All 10 Critical and High security findings (`SEC-01` through `SEC-10`) from the Phase 1 security audit and independent verification are now closed at the source-code level. The following items remain deferred to separately authorized phases:

1. **Database-Level Unique Constraint on `Payment.providerOrderId` (Phase 2 Schema):** Add `@unique` on `Payment.providerOrderId` to guarantee zero duplicate payment rows under concurrent multi-replica Stripe/Paymob webhook bursts.
2. **Production Secret Configuration (Ops / `.env`):** Set `VIDEO_TOKEN_SECRET` (distinct from `JWT_SECRET`, >= 32 chars) in production `services/course-service/.env`.
3. **Medium/Low Security Polish (`SEC-11`–`SEC-18`):** Rate limiting on `course-service` + Redis rate-limit store; replace remaining direct `error.message` 500 JSON strings with `globalErrorHandler`; HTML-escape `name` in `email.service.ts`; migrate hard-delete to soft-delete; tighten `assertBranchAccess` in `packages/shared`.
4. **Priority 1 Frontend UX Bugs:** Mount `<Toaster />` in `App.tsx`; fix `FinancialRestrictedPage` redirect loop; fix `AccountantReportsPage` `localStorage` key (`edu-user`); fix `/admin/risk`, `/admin/chatbot`, and `SharedLayout` dead controls; add refresh-token mutex in `api.ts`; fix `onReversalRequested` notification target (`ACCOUNTANT`) and shadowed `GET /api/courses/uploads`.
5. **Phase 2 Schema, Migration & Unified Financial Architecture:** Repair `20261105` vs `20261106` migration ordering, add `GRACE_PERIOD`/`LOCKED` enum values to migrations, convert 13 monetary `Float` columns to `Decimal(12, 2)`, add `Cashbox.ownerTeacherId`, unify BRD `CollectionDeskPage` into Accounting Core, and extend RLS to all 64 tables.
6. **Live Multi-Tenant Database E2E Tests (Blocked pending DB write authorization):** Execute live cross-institution E2E flows across all 6 roles once synthetic multi-tenant test data writes are authorized.
