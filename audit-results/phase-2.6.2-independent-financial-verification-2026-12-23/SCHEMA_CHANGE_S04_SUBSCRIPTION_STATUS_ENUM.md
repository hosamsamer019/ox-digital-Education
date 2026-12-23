# Phase 2.6.2 — Schema Change Assessment: S-04 (`SubscriptionPayment.status` String → Prisma Enum)

- **Recommendation:** **`CAN BE AVOIDED`** *(optional hygiene only; no broken security or financial invariant today).*
- **Current Schema (`packages/database/prisma/schema.prisma:1829`):**
  `status String @default("CONFIRMED") // CONFIRMED, CANCELLED`.
- **Live DB Value Audit Status:** `NOT EXECUTED` (disposable Postgres `127.0.0.1:5435` was unreachable).

## Independent Assessment
1. **Complete Codebase Status String Inventory:**
   - Written (all centralized in `services/user-service/src/services/brdSubscription.service.ts`): `'PENDING_APPROVAL'` (`L917`), `'CONFIRMED'` (`L1145`), `'CANCELLED'` (`L1475, L1605`).
   - Read/filtered: `'PENDING_APPROVAL'` (`L1135`), `'CONFIRMED'` (`brdSubscription.controller.ts:697`), `'CANCELLED'` (`brdSubscription.service.ts:1292, 1409, 1595`, `AccountantHomePage.tsx:383`, `ReceiptsManagementPage.tsx:138`).
   - Zero other status strings exist. *(Minor UI polish: `AccountantHomePage.tsx:383` renders `'معتمد ومرحل'` for any status `!== 'CANCELLED'`, which should distinguish `'PENDING_APPROVAL'` regardless of schema.)*
2. **Why It Can Be Avoided:**
   - No financial report or security check is broken by `String` storage (`brdSubscription.controller.ts:697` strictly filters `status: 'CONFIRMED'`).
   - Converting `String` → Prisma Enum requires `ALTER TABLE "SubscriptionPayment" ALTER COLUMN "status" TYPE ...`, which acquires an `ACCESS EXCLUSIVE` lock and aborts if any legacy row has unexpected/lowercase/null values.
3. **Pre-Migration SQL Audit (Only if Owner Chooses to Bundle With S-02/S-03):**
```sql
SELECT "status", COUNT(*) FROM "SubscriptionPayment" GROUP BY "status";
SELECT COUNT(*) FROM "SubscriptionPayment"
WHERE UPPER(TRIM("status")) NOT IN ('PENDING_APPROVAL', 'CONFIRMED', 'CANCELLED') OR "status" IS NULL;
```
