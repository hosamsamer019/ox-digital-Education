# Schema Before and After

- **`packages/database/prisma/schema.prisma` Before:** SHA-256 `2F1606704AB09E2DB0E72F1833DCF05E875E39454BE941C7771A8F3972A0DAFA`
- **`packages/database/prisma/schema.prisma` After:** SHA-256 `8E2B9459BD1C40D645BBDC2CABE7CE63D2B1C109859902CDC7FAE30283F70118`
- **Exact Diff (`+2` lines only):**
  1. `model Payment` (line 453): `+  @@unique([provider, providerOrderId])`
  2. `enum CollectionStatus` (line 1442): `+  PENDING_APPROVAL`
- **Unchanged Models Verified:**
  - `SubscriptionPayment.status` remains `String @default("CONFIRMED")`.
  - `enum FinancialAccessStatus` remains `{ ACTIVE, GRACE_PERIOD, LOCKED, RESTRICTED }` (no `PENDING_ACTIVATION` added).
- **Note on `npx prisma generate`:** Updated TypeScript/JS client definitions (`node_modules/.prisma/client/index.d.ts` confirmed `CollectionStatus.PENDING_APPROVAL`) before hitting a transient Windows `EPERM` lock on the unchanged `query_engine-windows.dll.node` binary; all `tsc --noEmit` checks and live Prisma Client runtime concurrency tests executed cleanly against the updated schema.
