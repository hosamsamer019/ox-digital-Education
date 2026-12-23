# Phase 2.6.2 — Schema Change Assessment: S-02 (`CollectionStatus.PENDING_APPROVAL`)

- **Recommendation:** **`GENUINELY NECESSARY`** (Approve for the next authorized schema migration phase.)
- **Current Schema (`packages/database/prisma/schema.prisma:1440-1444, 1146`):**
  `enum CollectionStatus { COLLECTED, DEPOSITED, REVERSED }`, `Collection.status @default(COLLECTED)`.

## Independent Assessment
1. **Why no existing status can safely represent pending approval:**
   - `createCollection` (`collections.controller.ts:285`) and `recordSubscriptionPayment` (`brdSubscription.service.ts:1009`) are forced to store unapproved collections as `status: 'COLLECTED'`.
   - `allocatedAmount === 0` is NOT a reliable proxy because legitimate approved advance/overpayment collections also have `allocatedAmount === 0`.
2. **Active Financial Reporting & Receipt Distortion Today:**
   - `reports.controller.ts:29, 60-76` (`getFinancialSummary`) and `reports.controller.ts:291-312` (`getIncomeBreakdown`) filter `status: 'COLLECTED'`, **counting unapproved collections as realized revenue** (unlike expenses at `:30`, which filter `status: 'APPLIED'`).
   - `collections.controller.ts:575-620` (`listCollections`) mixes unapproved collections into `COLLECTED` totals and cannot filter a dedicated manager approval queue.
   - `receipts.controller.ts:380-381` prints `'معتمد ومحصل'` ("Approved & Collected") on unapproved receipts!
   - `approveCollection` (`collections.controller.ts:1204-1215`) is forced to query `FinancialAuditEvent` as a fragile proxy for approval status.
3. **Migration Safety & Backfill:**
   - Additive PostgreSQL enum change (`ALTER TYPE "CollectionStatus" ADD VALUE 'PENDING_APPROVAL'`) — **non-blocking, zero table rewrite**.
   - Historical pre-Phase 2.6.1 `COLLECTED` rows remain valid (no mass backfill).
   - Targeted backfill only for Phase 2.6.1 collections having `FinancialAuditEvent.eventType = 'COLLECTION_RECORDED_PENDING_APPROVAL'` without a matching `'COLLECTION_APPROVED'` event.
   - Follow-up code updates required in `collections.controller.ts`, `brdSubscription.service.ts`, `receipts.controller.ts`, and `AccountantReportsPage.tsx`.
