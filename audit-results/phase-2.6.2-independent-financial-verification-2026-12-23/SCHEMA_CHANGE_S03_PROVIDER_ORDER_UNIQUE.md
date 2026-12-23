# Phase 2.6.2 — Schema Change Assessment: S-03 (Unique `Payment.providerOrderId`)

- **Recommendation:** **`GENUINELY NECESSARY` — specifically as COMPOSITE `@@unique([provider, providerOrderId])`** (NOT single-column `@unique`).
- **Current Schema (`packages/database/prisma/schema.prisma:446-447, 454`):**
  `provider String?`, `providerOrderId String?`, non-unique `@@index([providerOrderId])`.
- **Live DB Row Check Status:** `NOT EXECUTED` (disposable Postgres `127.0.0.1:5435` was unreachable).

## Independent Assessment
1. **Why DB-level uniqueness is genuinely necessary:**
   - `createPayment` (`course-service/src/controllers/payment.controller.ts:114-126`) inserts `Payment` without an advisory lock, while both `course-service` and `analytics-service` (`stripe.webhook.ts:18`) concurrently query/insert `Payment`. A database unique constraint is the only authoritative backstop against duplicate order rows.
2. **Why Composite `@@unique([provider, providerOrderId])` is Required:**
   - `PaymobProvider` (`paymob.provider.ts:118`) and `FawryProvider` (`fawry.provider.ts:83`) both return independent numeric order/reference IDs; a single-column `@unique` risks cross-provider collisions. Both webhook controllers already scope lookups by `provider`.
3. **NULL & Empty-String Hazards:**
   - PostgreSQL treats `NULL` as distinct (safe for manual/legacy payments with `providerOrderId IS NULL`).
   - Empty strings (`""`) collide in unique indexes; `createPayment` (`payment.controller.ts:123`) must normalize `'' -> null` (or use a partial unique index `WHERE "providerOrderId" IS NOT NULL AND "providerOrderId" <> ''`).

## Mandatory Pre-Migration Read-Only SQL Checks (Before Creating Index)
```sql
SELECT LOWER(COALESCE("provider", '')) AS norm_provider, "providerOrderId", COUNT(*)
FROM "Payment"
WHERE "providerOrderId" IS NOT NULL AND TRIM("providerOrderId") <> ''
GROUP BY 1, 2 HAVING COUNT(*) > 1;

SELECT COUNT(*) AS empty_order_ids FROM "Payment"
WHERE "providerOrderId" IS NOT NULL AND TRIM("providerOrderId") = '';

SELECT "provider", COUNT(*) FROM "Payment" GROUP BY "provider";
```
