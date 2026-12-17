# Phase 1.8 — Deferred Database Schema, Storage & Production Risks

The following items are explicitly outside Phase 1.8's local source-only authorization and require separate approval:

| # | Deferred Risk | Current Application-Level Mitigation | Exact Authorization Required |
|---|---|---|---|
| 1 | **`Payment.providerOrderId @unique` & `WebhookEvent(eventId @unique)`** | Unified `resolveStripeCanonicalIds` + `stripe-pay:<id>` `pg_advisory_xact_lock` + `withSerializedOrderKey`. | Phase 2 Database & Migration Authorization |
| 2 | **Monetary `Float` -> `@db.Decimal(12, 2)` (13 columns)** | Exact integer minor-unit `parseExactMinorUnits` rejecting sub-cent precision, underpayment, and overpayment. | Phase 2 Database & Migration Authorization |
| 3 | **`TemporaryAsset.institutionId` & `TemporaryAsset.uploaderId`** | Unlinked drafts fail closed on retrieval (`404`) and deletion (`403`); linked assets cannot be hijacked. Pre-save UUID draft attachment window remains until schema columns are added. | Phase 2 Database & Migration Authorization |
| 4 | **`Cashbox.ownerTeacherId`, `isHistoricalSettlement`, & Prisma migration order conflict (`20261105` vs `20261106`)** | Preserved existing schema untouched; documented in financial roadmap. | Phase 2 Database & Migration Authorization |
| 5 | **Existing Public Objects in Cloud Buckets (R2 / Supabase)** | New private `assessment-assets` uploads return `/uploads/assessment-assets/<uuid>` and proxy server-side via `fetchPrivateCloudAssetBuffer`. Existing public bucket ACLs/objects require ops migration. | Production Cloud Storage / Ops Authorization |
| 6 | **Official Paymob & Fawry Vendor Specification Verification** | Hardened state flags (`pending`, `is_voided`, `is_refunded`, `error_occured`, `integration_id`, `x-paymob-hmac`) and Fawry casing/undefined guards; real payments remain blocked. | External Provider Sandbox / Payment Activation Authorization |
| 7 | **Production `VIDEO_TOKEN_SECRET` & Production Redis Provisioning** | Both fail closed (`throw` / `503` / `process.exit(1)`) in `NODE_ENV=production` if unconfigured. | Production Environment & Ops Authorization |
| 8 | **Minor Follow-Up Hardening (Adversarial Review)** | `auth.controller.ts:227` (`logout` swallows `SessionStoreUnavailableError`) and `stripe.webhook.ts:123` (tolerates `session.currency === undefined`). | Can be bundled into Phase 2B source work |
