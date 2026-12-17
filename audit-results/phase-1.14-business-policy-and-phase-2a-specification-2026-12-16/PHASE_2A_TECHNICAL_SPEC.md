# Phase 2A Technical Specification — Proposed Financial & Payment Integrity Schema (Phase 1.14)

**Status:** SPECIFICATION ONLY — **NOT AUTHORIZED FOR IMPLEMENTATION.** Zero edits have been made to `packages/database/prisma/schema.prisma` or any migration file.

---

## 1. Change 1 — Provider-Scoped Uniqueness (`@@unique([provider, providerOrderId])`)

- **Current-State Evidence (`packages/database/prisma/schema.prisma:432-444`):**
  - `provider String?`, `providerOrderId String?`, only non-unique `@@index([providerOrderId])`.
  - Historical rows may contain mixed casing (`'STRIPE'` vs `'stripe'`) or duplicate `(provider, providerOrderId)` rows from pre-Phase 1.12 races.
- **Proposed Schema Design:**
  - Normalize `provider` values to lowercase (`'stripe'`, `'paymob'`, `'fawry'`).
  - Add composite unique constraint `@@unique([provider, providerOrderId], map: "Payment_provider_providerOrderId_key")` (PostgreSQL treats `NULL`s as distinct, so legacy rows with `providerOrderId = NULL` remain valid without failing uniqueness).
  - Add optional `idempotencyKey String? @unique` on `Payment` to prevent duplicate `POST /api/payments/create` intents.
- **Backfill & Compatibility Strategy:**
  1. Run read-only pre-migration audit SQL to detect mixed-case `provider` values and duplicate `(LOWER(provider), providerOrderId)` rows.
  2. Do **NOT** delete duplicates; if duplicates exist, present them to Product Owner for explicit archival/suffixing decision before adding the unique index.
  3. Normalize `provider = LOWER(TRIM(provider))` in a transaction, then create the unique index.
- **Rollback Considerations:** `DROP CONSTRAINT "Payment_provider_providerOrderId_key"` (non-destructive).
- **Service/API & Concurrency:** Keeps `pg_advisory_xact_lock` + adds DB-level `P2002` safety net so concurrent webhooks or `createPayment` races can never create duplicate `Payment` rows.

---

## 2. Change 2 — Monetary Precision (`Float` → `Decimal(12, 2)`)

- **Current-State Evidence:**
  - `Payment.amount Float` (`schema.prisma:425`) and `Course.price Float` (`schema.prisma:269`) use IEEE-754 double precision, whereas Institutional Accounting Core (`Collection.amountCollected`, `Cashbox.currentBalance`, `BankTransaction.amount`) already uses `Decimal @db.Decimal(12, 2)`.
- **Proposed Schema Design:**
  - `Payment.amount Decimal @db.Decimal(12, 2)`
  - `Payment.currency String @default("EGP") @db.VarChar(3)`
  - `Course.price Decimal @default(0) @db.Decimal(12, 2)`
  - Optional (pending `POL-02`): `Payment.refundedAmount Decimal @default(0) @db.Decimal(12, 2)` and `Course.currency String @default("EGP") @db.VarChar(3)`.
- **Backfill & Conversion Strategy (Requires Owner Approval on Rounding Rule):**
  1. Run pre-migration SQL checking for any `Payment.amount` or `Course.price` with `NaN`, `Infinity`, `< 0`, or `> 2` decimal places (`ABS(amount - ROUND(amount::numeric, 2)) > 0.0001`).
  2. Obtain explicit owner sign-off before applying `ALTER COLUMN ... TYPE NUMERIC(12,2) USING ROUND(amount::numeric, 2)`.
  3. Reconcile pre-migration vs post-migration `SUM(amount)` per institution/currency.
- **Service/API Changes:** Prisma returns `Prisma.Decimal` objects; update controllers (`payment.controller.ts`, `stripe.webhook.ts`, `course.controller.ts`, `analytics.controller.ts`) to convert via `.toFixed(2)` / exact minor-unit string parsing instead of floating-point `Number(x) * 100`.
- **Rollback Considerations:** Reverting `NUMERIC(12,2)` to `DOUBLE PRECISION` is possible from `pg_dump` backup, though `Decimal` is strictly higher precision.

---

## 3. Change 3 — Durable Webhook Idempotency (`model WebhookEvent`)

- **Current-State Evidence:** No `WebhookEvent` table exists. Deduplication relies solely on `Payment.status` checks, which cannot guarantee exactly-once event processing across retries, refunds, or out-of-order deliveries.
- **Proposed Schema Design:**
  ```prisma
  model WebhookEvent {
    id              String   @id @default(uuid())
    provider        String   // 'stripe' | 'paymob' | 'fawry'
    eventId         String   // Stripe evt_..., Paymob obj.id, Fawry fawryRefNumber:orderStatus
    eventType       String
    providerOrderId String?
    payloadHash     String   // SHA-256 of raw payload
    status          String   @default("RECEIVED") // RECEIVED, PROCESSED, IGNORED, FAILED
    errorMessage    String?
    processedAt     DateTime?
    createdAt       DateTime @default(now())

    @@unique([provider, eventId])
    @@index([provider, providerOrderId])
    @@index([status, createdAt])
  }
  ```
- **Idempotency & Concurrency Flow:**
  1. Verify cryptographic signature first (fail closed `400`/`503` before DB write).
  2. Inside `db.$transaction` + `pg_advisory_xact_lock`, attempt `tx.webhookEvent.create({ data: { provider, eventId, ... } })`.
  3. If `P2002` (unique violation) AND existing `status === 'PROCESSED'`, return HTTP `200` idempotently (no duplicate effect). If `status === 'FAILED'`, allow retry.
  4. Apply `Payment` + `CourseEnrollment` mutation atomically in the same transaction, then mark `WebhookEvent.status = 'PROCESSED'`.
- **Rollback Considerations:** Purely additive table; dropping `WebhookEvent` has zero impact on existing tables.

---

## 4. Change 4 — Authoritative `Payment.course` Relationship

- **Current-State Evidence (`schema.prisma:429`):** `courseId String?` is a plain scalar with NO `@relation` and NO `@@index([courseId])` (which caused `PAY-01` in Phase 1.11).
- **Proposed Schema Design:**
  - On `model Payment`:
    ```prisma
    courseId String?
    course   Course? @relation(fields: [courseId], references: [id], onDelete: Restrict)
    @@index([courseId])
    ```
  - On `model Course`: add back-relation `payments Payment[]`.
- **Existing-Data Compatibility & Migration:**
  1. Run pre-migration SQL: `SELECT id, "courseId" FROM "Payment" WHERE "courseId" IS NOT NULL AND "courseId" NOT IN (SELECT id FROM "Course");`
  2. If orphaned `courseId` rows exist, STOP and obtain owner instruction (e.g., archive `courseId` into `metadata.orphanedCourseId` and null `courseId`) before adding the FK constraint.
  3. Use `onDelete: Restrict` so a course with historical payments can NEVER be hard-deleted (preserving financial immutability; use `Course.deletedAt` soft-delete instead).
- **Service/API Changes:** Remove `(db as any)` casts in `payment.controller.ts` so TypeScript enforces valid Prisma relations at compile time.

---

## 5. Conditional Policy-Gated Schema Extensions (Pending Owner Approval)
- `PaymentStatus`: add `AUTHORIZED`, `VOIDED` (and `PARTIALLY_REFUNDED` if `POL-02` approved).
- `CourseEnrollment`: add `status` (`ACTIVE`/`REVOKED`), `revokedAt`, `revocationReason` (if `POL-03` approved).
- `BankTransactionAllocation`: 1-to-many allocation table (if `POL-07B` approved).
- `Cashbox.ownerTeacherId`: only if `CLAR-02` confirms teacher-owned cashboxes.

---

## 6. Mandatory Tests, Audit & Implementation Prerequisites
- **Required Tests:** Real PostgreSQL migration dry-run on disposable DB + rollback test; concurrent `Promise.all` webhook `P2002` idempotency test; `Decimal` minor-unit precision test; FK `onDelete: Restrict` test; full 5-service `tsc --noEmit` + Vitest + live E2E.
- **Audit & Observability:** Structured logs with `provider`, `eventId`, `providerOrderId`, `institutionId`, transition result (never logging secrets/raw PII), plus `FinancialAuditEvent` for manual adjustments/refunds.
- **Explicit Prerequisites Before Implementation:**
  1. Signed owner decisions in `OWNER_DECISION_REGISTER.md` (`POL-01..POL-08`, `CLAR-01..02`).
  2. Pre-migration data-quality audit results on target DB.
  3. Recoverable `pg_dump` backup + separate explicit Phase 2A implementation authorization.
