# S-02 — `CollectionStatus.PENDING_APPROVAL` Migration Evidence

**Status:** **`VERIFIED CLOSED` (APPLIED & VERIFIED)**

- **Prisma Schema:** Added `PENDING_APPROVAL` to `enum CollectionStatus` (`packages/database/prisma/schema.prisma:1441-1446`). Existing enum values (`COLLECTED`, `DEPOSITED`, `REVERSED`) preserved unchanged.
- **Migration Applied:** `20261223180000_add_pending_collection_approval_and_provider_order_unique` (`ALTER TYPE "CollectionStatus" ADD VALUE IF NOT EXISTS 'PENDING_APPROVAL';`).
- **Live PostgreSQL Verification (`pg_enum`):**
  - `COLLECTED` (sortorder `1`)
  - `DEPOSITED` (sortorder `2`)
  - `REVERSED` (sortorder `3`)
  - `PENDING_APPROVAL` (sortorder `4`)
- **Prisma Client Types (`node_modules/.prisma/client/index.d.ts:616-621`):** `CollectionStatus.PENDING_APPROVAL` generated and verified via `tsc --noEmit` (0 errors).
- **Live Concurrency Verification:** Scenario #1 inserted and verified `Collection.status = 'PENDING_APPROVAL'` on live PostgreSQL 15.19.
- **Historical Records:** Preserved untouched (`0` legacy `Collection` rows modified).
