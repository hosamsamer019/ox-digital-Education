# H-2.6 — Payment Provider Order Idempotency & Scoping

**Classification:** `PARTIALLY CLOSED` *(application-layer remediation complete; DB-level `S-03` `@@unique([provider, providerOrderId])` remains `BLOCKED BY SCHEMA APPROVAL`)*  
**Modified File:** `services/course-service/src/controllers/payment.controller.ts` (lines 114–129, 203–210, 320–327, 366–387)

## Implemented Application-Layer Remediations
1. **Empty/Whitespace Normalization:** `createPayment` normalizes empty or whitespace-only `providerOrderId` values to `null` and stores `provider` in canonical lowercase so blank strings never collide across orders.
2. **Provider-Scoped Webhook Lookups Across All Branches:**
   - **PAID branch (`L203-210`):** `tx.payment.findFirst` explicitly scopes `provider: providerName.toLowerCase()`.
   - **REFUNDED / CHARGEBACK branch (`L320-327`):** `tx.payment.findFirst` explicitly scopes `provider: providerName.toLowerCase()`.
   - **FAILED branch (`L366-387`):** Both `tx.payment.findFirst` and the fallback `tx.payment.updateMany` explicitly scope `provider: providerName.toLowerCase()`.
   - Prevents a Paymob order identifier from ever matching or mutating a Fawry or Stripe `Payment` row.
3. **Stripe Webhook Isolation:** Confirmed `services/analytics-service/src/controllers/stripe.webhook.ts` already scopes `provider: 'stripe'` and uses `pg_advisory_xact_lock`.

## Schema-Blocked Residual Limitation (`S-03`)
Application-level checks alone cannot guarantee uniqueness under concurrent inserts at the PostgreSQL engine level. Adding the composite unique constraint `@@unique([provider, providerOrderId])` to `Payment` in `packages/database/prisma/schema.prisma` (`S-03`) remains **`BLOCKED BY SCHEMA APPROVAL`** and requires separate owner authorization and duplicate-data cleanup verification before migration.
