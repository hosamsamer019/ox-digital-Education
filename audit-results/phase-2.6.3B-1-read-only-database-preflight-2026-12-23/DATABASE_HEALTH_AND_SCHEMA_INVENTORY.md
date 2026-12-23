# Database Health & Schema Inventory (Read-Only)

## 1. Instance Health Summary

| Metric | Observed Value |
|---|---|
| PostgreSQL Engine | `PostgreSQL 15.19 on x86_64-pc-linux-musl` |
| Database Size | `12 MB` |
| Public Table Count | `67` |
| User Schema Count | `1` (`public`) |
| Installed Extensions | `plpgsql` (`1.0`) |
| `_prisma_migrations` Table | **DOES NOT EXIST** (`to_regclass('public._prisma_migrations') = NULL`) |

## 2. Relevant Financial Tables Row Counts

| Table | Row Count |
|---|---|
| `Collection` | `0` |
| `Payment` | `0` |
| `SubscriptionPayment` | `0` |
| `Cashbox` | `0` |
| `CashboxTransaction` | `0` |
| `CashboxReconciliation` | `0` |
| `StudentObligation` | `0` |
| `FinancialIdempotencyRecord` | `0` |
| `FinancialAuditEvent` | `0` |
| `FinancialAdjustment` | `0` |
| `BranchReceiptCounter` | `0` |
| `StudentMonthlySubscription` | `1` |

## 3. Existing Enum & Table Structures (`Collection`, `Payment`, `SubscriptionPayment`)

- **Enum `CollectionStatus`:** `COLLECTED (1)`, `DEPOSITED (2)`, `REVERSED (3)`.
- **`Collection` (22 columns):** Matches `packages/database/prisma/schema.prisma:1133-1175` 1:1 (`status` is `CollectionStatus NOT NULL DEFAULT 'COLLECTED'`).
  - **Unique Indexes:** `Collection_pkey (id)`, `Collection_institutionId_receiptNumber_key ("institutionId", "receiptNumber")`.
  - **Non-Unique Indexes:** `cashboxId+collectedAt`, `cashierUserId`, `institutionId+collectedAt`, `status`, `studentId`.
  - **Foreign Keys:** `branchId`, `cashboxId`, `cashierUserId`, `institutionId`, `obligationId`, `payerUserId`, `studentId`.
- **`Payment` (14 columns):** Matches `packages/database/prisma/schema.prisma:434-458` 1:1 (`provider` is nullable `text`, `providerOrderId` is nullable `text`, `status` is `PaymentStatus NOT NULL DEFAULT 'PENDING'`).
  - **Unique Indexes:** `Payment_pkey (id)` only (no composite unique index on `(provider, providerOrderId)`).
  - **Non-Unique Indexes:** `branchId`, `createdAt`, `institutionId`, `providerOrderId`, `userId`.
  - **Foreign Keys:** `branchId`, `institutionId`, `userId`.
- **`SubscriptionPayment` (12 columns):** Matches `packages/database/prisma/schema.prisma:1822-1844` 1:1 (`status` is `text NOT NULL DEFAULT 'CONFIRMED'`).
  - **Indexes:** `pkey (id)`, `accountantId`, `branchId`, `studentId`.
  - **Foreign Keys:** `accountantId`, `studentId`.
