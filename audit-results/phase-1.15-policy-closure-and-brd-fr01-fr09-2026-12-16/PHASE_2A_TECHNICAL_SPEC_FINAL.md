# Phase 2A Technical Specification — FINAL (Documentation Only)

**Status:** **`PHASE 2A SPECIFICATION: COMPLETE`**  
**Execution Status:** **`PHASE 2A IMPLEMENTATION: NOT AUTHORIZED`** | **`REAL PAYMENT ACTIVATION: NOT AUTHORIZED`**

This specification incorporates all owner-approved Phase 1.14 policy decisions (`OWNER_POLICY_REGISTER.md`) and permanent single-branch / single-teacher constraints (`CLAR-02`: no `Cashbox.ownerTeacherId`, no `BankTransactionAllocation` multi-branch splits per `POL-07B`). **Zero financial schema edits or financial migrations were performed in this task.**

---

## Finalized Phase 2A Technical Items & Implementation Sequence

### Item 1 — Provider-Scoped Uniqueness (`@@unique([provider, providerOrderId])`)
- **Current State & Location:** `packages/database/prisma/schema.prisma:432-444` (`@@index([providerOrderId])`, non-unique; `provider` nullable string).
- **Prerequisites:** Read-only duplicate & case-sensitivity audit on target DB (`LOWER(TRIM(provider))`, `providerOrderId`); owner disposition of any existing duplicates (never silently delete).
- **Migration & Rollback:** Normalize `provider` to lowercase, add `@@unique([provider, providerOrderId])` + optional `idempotencyKey String? @unique`. Rollback: `DROP CONSTRAINT`.
- **Acceptance Tests:** Concurrent duplicate webhook `P2002` handling; null `providerOrderId` compatibility; cross-provider same-ID isolation.

### Item 2 — Monetary Precision (`Payment.amount` & `Course.price`: `Float` → `Decimal(12, 2)`)
- **Current State & Location:** `schema.prisma:269` (`Course.price Float`), `schema.prisma:425` (`Payment.amount Float`); Accounting Core already uses `Decimal(12, 2)`.
- **Prerequisites:** Historical precision audit checking `NaN`, `< 0`, or `> 2` decimals + **explicit owner approval of rounding rule (`ROUND(x::numeric, 2)`)**.
- **Migration & Rollback:** `ALTER COLUMN ... TYPE NUMERIC(12,2)` inside maintenance window after `pg_dump --format=custom`; verify pre- vs post-migration sums per institution/currency. Rollback: restore `pg_dump`.
- **Code Impact:** Update `payment.controller.ts`, `stripe.webhook.ts`, `course.controller.ts`, `analytics.controller.ts` to handle `Prisma.Decimal`.

### Item 3 — Durable Webhook Idempotency (`model WebhookEvent`)
- **Current State & Location:** Absent in `schema.prisma`.
- **Proposed Model:** `WebhookEvent` with `@@unique([provider, eventId])`, `eventType`, `providerOrderId`, `payloadHash`, `status` (`RECEIVED | PROCESSED | IGNORED | FAILED`), `processedAt`, `createdAt`.
- **Migration & Rollback:** Purely additive table; safe zero-downtime creation; rollback via `DROP TABLE "WebhookEvent"`.
- **Acceptance Tests:** Duplicate `eventId` returns `200` with zero side effects; `FAILED` event allows retry; concurrent `Promise.all` delivery executes exactly once.

### Item 4 — Authoritative `Payment.course` Relation (`onDelete: Restrict`)
- **Current State & Location:** `schema.prisma:429` (`courseId String?` with no FK or index).
- **Prerequisites:** Read-only orphan check (`Payment.courseId NOT IN (SELECT id FROM "Course")`); owner instruction if any orphan exists (archive ID into `metadata.orphanedCourseId` before nulling).
- **Migration & Rollback:** Add `course Course? @relation(fields: [courseId], references: [id], onDelete: Restrict)` + `@@index([courseId])` + back-relation on `Course`; remove `(db as any)` casts in `payment.controller.ts`. Rollback: `DROP CONSTRAINT`.

### Removed / Excluded from Phase 2A Scope (Per Owner Decisions)
- `Cashbox.ownerTeacherId`: **REMOVED** (`CLAR-02`: single cashbox for single branch).
- `BankTransactionAllocation` (multi-branch split): **NOT APPLICABLE** (`POL-07B`: single branch only).
- Financial policy defaults (`POL-05` monetary thresholds, `POL-07C` grace days, `POL-01` student pre-start formula): **DEFERRED** until owner provides exact values.

### Dependencies & Safe Sequence
1. Owner supplies pending values (`POL-05` thresholds, `POL-07C` grace days, rounding rule approval) + separate Phase 2A authorization.
2. Verified `pg_dump` backup + read-only duplicate/orphan/precision SQL audit.
3. Apply additive `WebhookEvent` → normalize `provider` + add `@@unique` → add `Payment.course` FK → convert `Float` to `Decimal(12, 2)` → regenerate Prisma Client & run full 5-service test matrix.
