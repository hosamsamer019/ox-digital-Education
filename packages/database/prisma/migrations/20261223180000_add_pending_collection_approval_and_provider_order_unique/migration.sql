-- Phase 2.6.3B-2: Owner-Approved Additive Financial Schema Migration
-- S-02: Add PENDING_APPROVAL to CollectionStatus enum (additive, preserves existing values and records)
-- S-03: Add provider-scoped composite unique index on Payment(provider, providerOrderId)
--       (PostgreSQL 15 default NULLS DISTINCT preserves multiple NULL providerOrderId rows)

-- AlterEnum
ALTER TYPE "CollectionStatus" ADD VALUE IF NOT EXISTS 'PENDING_APPROVAL';

-- CreateIndex
CREATE UNIQUE INDEX "Payment_provider_providerOrderId_key" ON "Payment"("provider", "providerOrderId");
