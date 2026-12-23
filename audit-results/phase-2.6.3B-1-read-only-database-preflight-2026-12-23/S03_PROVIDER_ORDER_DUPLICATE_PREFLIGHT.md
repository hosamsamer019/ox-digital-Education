# S-03 — `Payment` Provider Order Uniqueness Preflight

**Classification (Disposable Target `ox_digital_disposable_verify`):** **`READY FOR ADDITIVE UNIQUE CONSTRAINT`** *(subject to `_prisma_migrations` baseline in Phase 2.6.3B-2)*

## 1. Live Database Evidence (Read-Only)

| Metric | Observed Value |
|---|---|
| Total `Payment` records | `0` |
| `providerOrderId IS NULL` | `0` |
| Empty or whitespace-only `providerOrderId` | `0` |
| Non-empty `providerOrderId` | `0` |
| Duplicate `(lower(provider), btrim(providerOrderId))` pairs | `0` |
| Distinct `provider` casing variants | `0` (table empty) |
| Existing unique index on `(provider, providerOrderId)` | None (only `Payment_pkey` and non-unique `Payment_providerOrderId_idx`) |

## 2. Application Normalization & Webhook Audit
- **`course-service/src/controllers/payment.controller.ts`:**
  - `createPayment` normalizes empty/whitespace `providerOrderId` to `null` and stores `provider` in canonical lowercase (`paymob`, `fawry`, etc.).
  - `handleWebhook` scopes `tx.payment.findFirst` and fallback `updateMany` by `provider: providerName.toLowerCase()` across **PAID**, **REFUNDED**, and **FAILED** branches.
- **`analytics-service/src/controllers/stripe.webhook.ts`:**
  - Consistently writes `provider: 'stripe'` (lowercase) and scopes webhook lookups with `provider: 'stripe'` under `pg_advisory_xact_lock`.

## 3. PostgreSQL 15 `NULL` Semantics & Index Behavior
- Standard PostgreSQL 15 `CREATE UNIQUE INDEX "Payment_provider_providerOrderId_key" ON "Payment"("provider", "providerOrderId");` uses default **`NULLS DISTINCT`** semantics.
- Therefore:
  - Multiple `Payment` rows with `providerOrderId IS NULL` (e.g., pending checkout initiation before provider returns an order ID) remain **fully allowed**.
  - Any two rows with the same non-null `(provider, providerOrderId)` are **strictly rejected** by PostgreSQL (`23505 unique_violation`), even under concurrent transactions.
  - Because `createPayment` normalizes empty/whitespace strings to `null`, blank strings cannot collide.
- **Production/Staging Caveat:** Before applying S-03 to any non-empty environment, re-run the exact read-only duplicate & casing query from `QUERY_EVIDENCE.md` on that environment.
