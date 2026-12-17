# Phase 1.9 — Deferred Database Schema, External Verification & Container Ops Prerequisites

These items cannot be resolved within local read-only / non-schema phases and require explicit separate authorization:

1. **Database Schema & Migration Authorization (Phase 2A):**
   - `Payment.providerOrderId` DB-level `@unique` (or composite `(provider, providerOrderId)`).
   - Persistent `WebhookEvent(id, provider, eventId @unique, processedAt)` idempotency table.
   - `Float` -> `@db.Decimal(12, 2)` migration across `Payment.amount`, `Course.price`, and 10 BRD money columns.
   - `TemporaryAsset.institutionId` and `TemporaryAsset.uploaderId` for durable draft asset ownership.
   - `Cashbox.ownerTeacherId`, `isHistoricalSettlement`, and Prisma migration-order conflict reconciliation (`20261105` vs `20261106`).
2. **Pre-Staging / Pre-Production Application & Container Hardening (Before Any Containerized or Staging Run):**
   - Fix `docker-compose.production.yml` & `docker-compose.yml`: add `HOST=0.0.0.0` inside containers (while keeping host port bindings `127.0.0.1:`), add `REDIS_URL` & `depends_on: redis` to `user-service` and `analytics-service`, and configure payment webhook secrets.
   - Fix `auth.controller.ts` (`logout` `SessionStoreUnavailableError` handling, `refreshToken` `503` & atomic rotation), `redis.ts` staging `reconnectStrategy`, `assessment.controller.ts` (`submitAssessment` post-expiry grading, `startAssessment` ordering, `lessonId` ownership), payment non-terminal states & cross-service Stripe enrollment race, ESM lazy env reads in `storage.adapter.ts`/`paymob.provider.ts`/`fawry.provider.ts`, and `stop_server.bat` `IMAGENAME eq cmd.exe`.
3. **External Storage & Payment Provider Authorization:**
   - Provision a dedicated non-public cloud bucket for `assessment-assets` and migrate any legacy objects out of public buckets.
   - Obtain official Paymob and Fawry merchant webhook specifications and verify signatures/state machines in authorized provider sandboxes before enabling real payments.
   - Provision production `VIDEO_TOKEN_SECRET` (>= 32 chars, distinct from `JWT_SECRET`) and production Redis auth/TLS.
