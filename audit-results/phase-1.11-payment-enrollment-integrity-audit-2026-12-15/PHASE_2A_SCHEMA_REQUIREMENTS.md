# Phase 2A Database Schema Requirements & Migration Risks (Phase 1.11)

**Current Schema Inspected:** `packages/database/prisma/schema.prisma` (read-only; zero modifications made).

---

## 1. Current Schema State vs. Required Constraints

| Area | Current Schema (`schema.prisma`) | Exact Gap / Defect | Required Phase 2A Change |
|---|---|---|---|
| `Payment` → `Course` relation | `courseId String?` (`line 429`), **NO `@relation`**, no `@@index([courseId])` | Causes **FATAL `PrismaClientValidationError` (`PAY-01`)** on `include: { course: true }`; allows dangling/cross-institution `courseId`. | Add `course Course? @relation(fields: [courseId], references: [id], onDelete: Restrict)` + back-relation `payments Payment[]` on `Course` + `@@index([courseId])`. |
| `Payment.providerOrderId` uniqueness | `providerOrderId String?` (`line 433`), `@@index([providerOrderId])` (`line 440`) — **NOT `@unique`** | Allows duplicate `Payment` rows for the same provider order under races. | Add `@@unique([provider, providerOrderId])` (preferred over bare `@unique` so two providers never collide; PostgreSQL allows multiple `NULL`s). Normalize `provider` casing (`'stripe'`, `'paymob'`, `'fawry'`). |
| `CourseEnrollment(studentId, courseId)` | `@@unique([studentId, courseId])` (`line 299`) | **PRESENT & ADEQUATE** for preventing duplicate enrollments. Missing `status` / `revokedAt` / `paymentId` if refund revocation is approved. | Optional (pending business policy): add `status`, `revokedAt`, `revocationReason`, `paymentId` FK. |
| Webhook Event Idempotency | **ABSENT** | No durable event-ID deduplication (`evt_...`, Paymob `obj.id`, Fawry ref+status). | Add `model WebhookEvent { id String @id @default(uuid()); provider String; eventId String; eventType String; payloadHash String; status String; processedAt DateTime?; createdAt DateTime @default(now()); @@unique([provider, eventId]) }`. |
| Monetary Precision | `Payment.amount Float` (`line 425`), `Course.price Float` (`line 269`) | IEEE-754 floating-point drift; cannot enforce exact minor-unit accounting at DB level. | Migrate `Payment.amount` and `Course.price` to `Decimal @db.Decimal(12, 2)` (or add integer `amountMinor Int`). Enforce `currency String @default("EGP") @db.VarChar(3)`. |
| `PaymentStatus` Enum | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `REFUNDED` (`lines 790-796`) | Missing `AUTHORIZED`, `VOIDED`, `PARTIALLY_REFUNDED` (if partial refunds are approved). | Extend `PaymentStatus` enum cleanly via `ALTER TYPE ... ADD VALUE` (additive, backward-compatible). |
| Payment Creation Idempotency | **ABSENT** | Concurrent `POST /api/payments/create` double-charges students. | Add `idempotencyKey String? @unique` (or `@@unique([userId, idempotencyKey])`) on `Payment`. |
| Accounting Core Link | **ABSENT** | Online `Payment` completions have zero link to `Collection` / `StudentFinancialAccount` / `CashboxTransaction`. | Define explicit Phase 2A/2B reconciliation link (`Payment.collectionId String? @unique` or unified ledger posting). |

---

## 2. Migration Safety & Backward-Compatibility Risks

1. **Pre-Migration Duplicate & Orphan Audit Required:**
   - Before adding `@@unique([provider, providerOrderId])`, normalize existing `provider` values to lowercase (`'STRIPE'` → `'stripe'`) and deduplicate any existing `(provider, providerOrderId)` duplicates.
   - Before adding FK `Payment.courseId → Course.id`, verify no orphaned `courseId` values reference deleted/nonexistent `Course` rows.
2. **Float-to-Decimal Conversion:**
   - Existing `Float` values (e.g., `19.990000000000002`) must be rounded safely with `ROUND(amount::numeric, 2)` during migration and verified against historical totals before switching.
3. **Zero-Downtime / Rollback Strategy:**
   - Adding nullable columns, new tables (`WebhookEvent`), and `ALTER TYPE "PaymentStatus" ADD VALUE` are additive and non-destructive.
   - Unique constraints and `Float -> Decimal` conversions require a maintenance window or expand-and-contract deployment.
4. **Prisma Client Regeneration:**
   - All five backend services share `@prisma/client` via `packages/database`; regenerating the client after Phase 2A schema edits requires rebuilding and re-typechecking all services (and removing `(db as any)` casts in `payment.controller.ts` so TypeScript catches invalid `include` fields at compile time!).
