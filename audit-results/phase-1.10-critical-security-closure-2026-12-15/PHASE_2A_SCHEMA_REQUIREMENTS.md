# Phase 2A — Authoritative Database Schema Requirements (Deferred — Requires Separate DB Authorization)

1. **`TemporaryAsset` Durable Ownership (`packages/database/prisma/schema.prisma:841-858`):**
   - Add `institutionId String` (indexed, FK -> `Institution`) and `uploaderId String` (indexed, FK -> `User`).
   - Enforce `institutionId === callerInstitutionId` inside `linkQuestionAssetsToAssessment`, `deleteQuestionAsset`, and `cleanupAssessmentAssets` (eliminating the pre-save draft UUID attachment window and enabling safe draft deletion).
   - Separate private cloud bucket (`CLOUDFLARE_R2_PRIVATE_BUCKET` / private Supabase bucket) + legacy object migration plan.
2. **Payment Uniqueness & Exact Monetary Types (`schema.prisma:420-444`):**
   - Add `@unique` on `Payment.providerOrderId` (or composite `@@unique([provider, providerOrderId])`).
   - Add `WebhookEvent(id, provider, eventId @unique, processedAt)` for durable cross-event replay protection.
   - Migrate `Payment.amount`, `Course.price`, and 10 BRD money columns from `Float` to `@db.Decimal(12, 2)`.
3. **Unified Financial Ledger Schema (Preserved from Earlier Phases):**
   - Add `Cashbox.ownerTeacherId` with unique `(institutionId, branchId, ownerTeacherId)`.
   - Add `isHistoricalSettlement` flag for externally settled BRD cutover; remove `onDelete: Cascade` from `StudentAuditLog`.
   - Reconcile Prisma migration-order conflict (`20261105` vs `20261106` and missing `GRACE_PERIOD`/`LOCKED` enums in SQL migrations).
