# S-03 — `Payment` Provider Order Uniqueness Migration Evidence

**Status:** **`VERIFIED CLOSED` (APPLIED & VERIFIED)**

- **Prisma Schema:** Added `@@unique([provider, providerOrderId])` to `model Payment` (`packages/database/prisma/schema.prisma:453`). Column order is strictly `(provider, providerOrderId)`.
- **Migration Applied:** `20261223180000_add_pending_collection_approval_and_provider_order_unique` (`CREATE UNIQUE INDEX "Payment_provider_providerOrderId_key" ON "Payment"("provider", "providerOrderId");`).
- **Live PostgreSQL Verification (`pg_indexes`):**
  `CREATE UNIQUE INDEX "Payment_provider_providerOrderId_key" ON public."Payment" USING btree (provider, "providerOrderId")`
- **Live Multi-Connection Concurrency Verification (Scenario #10):**
  - Two concurrent inserts with `('paymob', 'ord_conc_...')` -> **1 succeeded**, **1 rejected with PostgreSQL `23505`** on `Payment_provider_providerOrderId_key`.
  - Same order ID under a different provider `('fawry', 'ord_conc_...')` -> **SUCCEEDED** (provider-scoped, not global).
  - Two rows with `('paymob', NULL)` -> **BOTH SUCCEEDED** (PostgreSQL 15 default `NULLS DISTINCT`).
