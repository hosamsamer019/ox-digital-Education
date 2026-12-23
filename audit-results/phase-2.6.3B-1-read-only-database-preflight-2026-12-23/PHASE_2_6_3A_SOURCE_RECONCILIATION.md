# Phase 2.6.3A Source Reconciliation (Read-Only)

All 9 modified Phase 2.6.3A source files were verified unchanged since Phase 2.6.3A closeout (zero source edits made in Phase 2.6.3B-1).

| Check | Status | Verified Source Evidence |
|---|---|---|
| `pg_advisory_xact_lock` used inside intended Prisma `$transaction` | **VERIFIED** | `collections.controller.ts:227` (`collection:idemp`), `collections.controller.ts:1005` (`collection:reversal`), `brdSubscription.service.ts:802` (`brd:pay`), `brdSubscription.service.ts:1430` (`brd:cancel`), `cashbox.controller.ts:201` (`cashbox:reconcile`). |
| Transaction and lock share the same PostgreSQL connection | **VERIFIED** | Every `pg_advisory_xact_lock` and `pg_try_advisory_xact_lock` executes on the `tx` client inside `db.$transaction(...)`, pinning lock + queries + release to one connection. Zero `pg_try_advisory_lock` / `pg_advisory_unlock` remain. |
| Idempotency checked before receipt allocation | **VERIFIED** | Both `createCollection` and `recordSubscriptionPayment` (step 0) check `financialIdempotencyRecord` before `branchReceiptCounter.upsert`. |
| Request hashes are scope-safe | **VERIFIED** | SHA-256 hash covers `{ studentId, amount, currency, tenders, cashboxId }` (or `{ studentId, teacherId, months, amount, receivingMethod }` in BRD); lookup key is scoped by `(institutionId, idempotencyKey)`. |
| Pending Collection filtering preserves confirmed revenue | **VERIFIED** | `resolvePendingApprovalCollectionIds` only excludes collections with `COLLECTION_RECORDED_PENDING_APPROVAL` lacking `COLLECTION_APPROVED` or mirrored `SubscriptionPayment.status === 'PENDING_APPROVAL'`. Confirmed collections are never omitted. |
| BRD mirrored Collections handled correctly | **VERIFIED** | `approveCollection` blocks `[BRD_PAYMENT:` (`409 BRD_APPROVAL_REQUIRED`); `reviewBrdPaymentCancellation` reverses mirrored `[BRD_PAYMENT:<id>]` Collection and allocations. |
| Reversal Cashbox checks use atomic current balance | **VERIFIED** | Both `reviewBrdPaymentCancellation` and `reviewReversal` use `tx.cashbox.updateMany({ where: { ..., currentBalance: { gte } } })` returning `409 INSUFFICIENT_CASHBOX_BALANCE`, and `reviewReversal` skips debit if Accountant credit was deferred. |
| Reconciliation lock protects full critical section | **VERIFIED** | `reconcileCashbox` executes lock, fresh cashbox read, `existingRec` check, accountant immutability guard (`409`), shift aggregation, upsert, and audit event inside one `$transaction`. |
| Provider lookups use normalized provider scope | **VERIFIED** | `payment.controller.ts` normalizes empty `providerOrderId` to `null` and scopes PAID, REFUNDED, and FAILED webhook lookups by `provider: providerName.toLowerCase()`. |
| No accidental schema or `.env` changes | **VERIFIED** | `packages/database/prisma/schema.prisma` hash unchanged (`2F1606704AB09E2DB0E72F1833DCF05E875E39454BE941C7771A8F3972A0DAFA`); zero `.env` edits. |
