# Phase 2.6.3A — Unresolved Database & Schema Requirements

No Prisma schema changes, SQL DDL/DML, or migrations were executed in Phase 2.6.3A. `packages/database/prisma/schema.prisma` remains completely untouched (`SHA-256: 2F1606704AB09E2DB0E72F1833DCF05E875E39454BE941C7771A8F3972A0DAFA`).

The following database-level items remain **`BLOCKED BY SCHEMA APPROVAL`** or **`NOT TESTED`** pending separate owner authorization:

## 1. Schema Proposal `S-02`: `CollectionStatus.PENDING_APPROVAL` (Recommended)
- **Status:** `BLOCKED BY SCHEMA APPROVAL`
- **Impact:** Currently, unapproved Accountant collections and mirrored BRD payments are stored in the `Collection` table with `status = 'COLLECTED'`. Application-layer guards in `reports.controller.ts`, `receipts.controller.ts`, `receiptPdf.service.ts`, and `collections.controller.ts` filter/flag pending rows using `FinancialAuditEvent` and `SubscriptionPayment.status`. However, direct `status: 'COLLECTED'` queries (such as `listCollections` or external BI/SQL reporting) still see unapproved rows as `COLLECTED`.
- **Required Owner Action:** Approve adding `PENDING_APPROVAL` to `enum CollectionStatus` in `schema.prisma` and plan a backward-compatible migration (preserving historical approved `COLLECTED` rows untouched).

## 2. Schema Proposal `S-03`: Composite `@@unique([provider, providerOrderId])` on `Payment` (Recommended)
- **Status:** `BLOCKED BY SCHEMA APPROVAL`
- **Impact:** Application-layer code in `payment.controller.ts` now normalizes empty `providerOrderId` to `null` and scopes all webhook lookups (PAID, REFUNDED, FAILED) by `provider`. However, without a database-level composite unique index, concurrent payment creation calls from the same provider could still race at the PostgreSQL layer.
- **Required Owner Action:** Before migration, run a read-only duplicate check on non-null `(provider, providerOrderId)` pairs in the target database, then approve adding `@@unique([provider, providerOrderId])` to `Payment`.

## 3. Real PostgreSQL Multi-Connection Concurrency Verification (Phase 2.6.3B Candidate)
- **Status:** `NOT TESTED` (prohibited in Phase 2.6.3A)
- **Scope:** Execute the Phase 2.6.2 `POSTGRES_CONCURRENCY_TEST_PLAN.md` against an explicitly authorized, isolated disposable PostgreSQL instance (`127.0.0.1:5435`, `ox_digital_disposable_verify`) to verify real engine-level behavior of:
  - `pg_advisory_xact_lock` under concurrent `createCollection`, `recordSubscriptionPayment`, `reviewReversal`, and `reconcileCashbox`.
  - `pg_try_advisory_xact_lock` across two parallel Node worker processes for `brdDailyLock.scheduler.ts` and `monthlyFeeRestriction.scheduler.ts`.
  - Atomic `cashbox.updateMany({ currentBalance: { gte: amount } })` under concurrent reversal/cancellation debits.
