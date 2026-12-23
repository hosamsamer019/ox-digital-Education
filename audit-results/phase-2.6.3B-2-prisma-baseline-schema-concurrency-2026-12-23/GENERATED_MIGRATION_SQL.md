# Generated Additive Migration SQL

**Migration File:** `packages/database/prisma/migrations/20261223180000_add_pending_collection_approval_and_provider_order_unique/migration.sql`  
**SHA-256:** `1055E6E8A42859D51376B1032B64BD77B323047BAE8C310AE58E7FB4CD3347A6`  
**Applied via:** `npx prisma migrate deploy` (`exit 0`)

```sql
-- Phase 2.6.3B-2: Owner-Approved Additive Financial Schema Migration
-- S-02: Add PENDING_APPROVAL to CollectionStatus enum (additive, preserves existing values and records)
-- S-03: Add provider-scoped composite unique index on Payment(provider, providerOrderId)
--       (PostgreSQL 15 default NULLS DISTINCT preserves multiple NULL providerOrderId rows)

-- AlterEnum
ALTER TYPE "CollectionStatus" ADD VALUE IF NOT EXISTS 'PENDING_APPROVAL';

-- CreateIndex
CREATE UNIQUE INDEX "Payment_provider_providerOrderId_key" ON "Payment"("provider", "providerOrderId");
```

**Safety Audit:** Zero `DROP`, `RESET`, `TRUNCATE`, `DELETE`, table recreation, or unapproved DDL/DML.
