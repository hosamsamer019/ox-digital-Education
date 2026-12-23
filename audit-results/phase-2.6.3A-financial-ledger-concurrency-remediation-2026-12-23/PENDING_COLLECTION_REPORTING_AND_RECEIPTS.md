# L-03 — Pending Collection Reporting & Receipts

**Classification:** `PARTIALLY CLOSED` *(application-layer remediation complete; schema enum `S-02` `CollectionStatus.PENDING_APPROVAL` remains `BLOCKED BY SCHEMA APPROVAL`)*

## Modified Files
- `services/user-service/src/controllers/accounting/collections.controller.ts`
- `services/user-service/src/services/brdSubscription.service.ts`
- `services/user-service/src/controllers/accounting/reports.controller.ts`
- `services/user-service/src/controllers/accounting/receipts.controller.ts`
- `services/user-service/src/services/receiptPdf.service.ts`

## Implemented Application-Layer Remediations
1. **Deferred Cashbox Credits:**
   - `createCollection` defers `Cashbox` balance increments and `CashboxTransaction` posting when `userRole === 'ACCOUNTANT'`; Cashbox is credited atomically only inside `approveCollection` upon Primary Manager approval.
   - `recordSubscriptionPayment` creates the mirrored `Collection` with `allocatedAmount: 0, unallocatedAmount: amount` and defers `Cashbox` crediting until `approveSubscriptionPayment`.
2. **No Premature Immutable Receipt Persistence or Confirmed Notifications:**
   - `createCollection` gates `NotificationEventService.onCollectionConfirmed`, `persistReceiptPdf`, and `NotificationEventService.onReceiptReady` behind `if (!requiresManagerApproval)`.
   - `getReceiptPdf` serves pending receipts as an uncached draft (`X-Receipt-Storage: PENDING_APPROVAL_DRAFT`) without writing to write-once durable disk storage.
3. **Accurate Receipt Rendering (JSON, HTML, PDF):**
   - `getReceiptDetails` computes and returns `isPendingApproval` and `effectiveStatus: 'PENDING_APPROVAL'`.
   - `getReceiptHtml` renders `'قيد المراجعة — بانتظار اعتماد المدير'` instead of `'معتمد ومحصل'`.
   - `generateReceiptPdfBuffer` (`receiptPdf.service.ts`) renders `'DRAFT RECEIPT — PENDING PRIMARY MANAGER APPROVAL'` and amber `'PENDING PRIMARY MANAGER APPROVAL (UNCONFIRMED)'` instead of `'OFFICIAL FINANCIAL RECEIPT'` / `'CONFIRMED / COLLECTED'`.
4. **Confirmed vs. Pending Financial Reports:**
   - `resolvePendingApprovalCollectionIds` in `reports.controller.ts` identifies unapproved `COLLECTION_RECORDED_PENDING_APPROVAL` collections and mirrored `PENDING_APPROVAL` BRD payments.
   - `getFinancialSummary` excludes pending IDs from confirmed `lifetime` / `currentMonth` totals and reports them separately under `pendingApproval: { pendingCollectionsAmount, pendingCollectionsCount }`.
   - `getIncomeBreakdown` excludes pending IDs from confirmed payment-method revenue totals.

## Schema-Blocked Residual Limitation (`S-02`)
Because `CollectionStatus` in `packages/database/prisma/schema.prisma` does not yet contain `PENDING_APPROVAL` (schema edits are prohibited in Phase 2.6.3A), raw database rows for unapproved collections still store `status = 'COLLECTED'`. Generic list queries (`listCollections`) or ad-hoc SQL/Prisma queries filtering strictly on `status: 'COLLECTED'` cannot distinguish pending rows natively without `S-02`.
