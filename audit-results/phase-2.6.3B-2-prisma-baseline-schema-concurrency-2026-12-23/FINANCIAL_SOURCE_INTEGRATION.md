# Stage D — Minimal Financial Source Integration

Only 4 source files directly affected by `CollectionStatus.PENDING_APPROVAL` were updated (zero refactoring, zero `.env` edits, zero business-policy changes):

| File | Exact Minimal Integration |
|---|---|
| `services/user-service/src/controllers/accounting/collections.controller.ts` | `createCollection` sets `status: userRole === 'ACCOUNTANT' ? 'PENDING_APPROVAL' : 'COLLECTED'`; `approveCollection` atomically transitions `status: 'PENDING_APPROVAL' -> 'COLLECTED'` inside `db.$transaction` under `pg_advisory_xact_lock` before crediting Cashbox and writing `COLLECTION_APPROVED`. |
| `services/user-service/src/services/brdSubscription.service.ts` | `recordSubscriptionPayment` creates the mirrored `[BRD_PAYMENT:<id>]` `Collection` with `status: 'PENDING_APPROVAL'`; `approveSubscriptionPayment` transitions it to `status: 'COLLECTED'` with `allocatedAmount: payment.totalAmount, unallocatedAmount: 0`. |
| `services/user-service/src/controllers/accounting/receipts.controller.ts` | `getReceiptDetails`, `getReceiptPdf`, and `getReceiptHtml` natively check `collection.status === 'PENDING_APPROVAL'` first while preserving backward-compatible audit-event/BRD fallback for any legacy `COLLECTED` rows. |
| `services/user-service/src/controllers/accounting/reports.controller.ts` | `getFinancialSummary` confirmed queries naturally exclude `PENDING_APPROVAL` (`status: 'COLLECTED'`), while `pendingCollectionsAgg` aggregates `{ status: 'PENDING_APPROVAL' }` OR legacy `pendingCollectionIds` under `pendingApproval`. |
