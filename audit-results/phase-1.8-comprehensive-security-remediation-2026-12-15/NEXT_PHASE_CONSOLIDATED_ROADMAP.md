# OX-DIGITAL Education — Next-Phase Consolidated Roadmap (Post-Phase 1.8)

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)

---

## Phase 2A — Authoritative Schema & Migration Reconciliation *(Requires Separate Database Authorization)*
- Reconcile Prisma migration ordering conflict (`20261105` vs `20261106`, missing `GRACE_PERIOD`/`LOCKED` enums).
- Add `Cashbox.ownerTeacherId` with unique `(institutionId, branchId, ownerTeacherId)` constraint.
- Add `@unique` on `Payment.providerOrderId` (or composite `(provider, providerOrderId)`) and `WebhookEvent(id, provider, eventId @unique, processedAt)`.
- Migrate `Payment.amount`, `Course.price`, and 10 BRD money columns from `Float` to `@db.Decimal(12, 2)`.
- Add `TemporaryAsset.institutionId` + `TemporaryAsset.uploaderId`, add `isHistoricalSettlement`, and remove `onDelete: Cascade` from `StudentAuditLog`.

## Phase 2B — Unified Financial Ledger & Dual-Control Closure *(Follows Phase 2A)*
- Route `CollectionDeskPage` / BRD payments into Institutional Accounting Core (`Collection`, `CollectionTender`, `CashboxTransaction`, Cairo sequential receipt).
- Auto-provision teacher-owned cashboxes on teacher-branch assignment; separate owner from operator.
- Implement `WALLET -> OTHER` tender mapping with metadata preservation.
- Add `GET /api/accounting/reversals`, fix `onReversalRequested` notification target to `ACCOUNTANT`, retire unilateral BRD `cancelPayment`, wrap `reconcileCashbox` in `$transaction`, add discrepancy resolution endpoint, allow `TEACHER` read of own expenses, enforce `disbursedById !== approvedById`, and write `FinancialAuditEvent` on every financial mutation.
- Bundle minor adversarial hardening notes (`auth.controller.ts:227` `logout` Redis error handling; `stripe.webhook.ts:123` strict required `currency`).

## Phase 3 — Frontend & Role UX Completion *(Local Source Only)*
- Auto-fetch authoritative unified price in `CollectionDeskPage.tsx`.
- Build Accountant Reversal Approval Queue UI, Manager Discrepancy Resolution tab in `ApprovalsPage.tsx`, and simple Teacher Operational Collection & Expense UI.
- Fix remaining broken routes, dead buttons, `localStorage` keys, pagination, RTL/Arabic localization, and Parent private-asset access linkage.

## Phase 4 — Staging Readiness & Live Payment Gate *(Requires Separate Staging / Production Authorization)*
- Provision production `VIDEO_TOKEN_SECRET` (>= 32 chars, distinct from `JWT_SECRET`) and production Redis auth/TLS.
- Migrate cloud bucket privacy for `assessment-assets` and re-secure any legacy public objects.
- Verify Paymob & Fawry HMAC algorithms against official vendor docs and sandboxes.
- Run live PostgreSQL multi-tenant & concurrent webhook integration tests before any staging or production activation.
