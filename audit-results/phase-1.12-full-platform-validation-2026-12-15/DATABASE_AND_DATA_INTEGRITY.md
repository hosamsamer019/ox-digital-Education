# Database & Data Integrity Report (Phase 1.12)

## 1. Environment Isolation & Backups
- **Dedicated Disposable Container:** `ox-digital-p112-postgres` (`postgres:15-alpine`), bound strictly to `127.0.0.1:5436:5432`, volume `ox-digital-p112-postgres-data`.
- **Dedicated Disposable Database:** `ox_digital_disposable_p112` (verified compliant with `packages/database/src/index.ts` `ox_digital_disposable_*` guard).
- **Pre-existing Local DBs Untouched:** `ox-digital-verify-postgres` (`127.0.0.1:5435`) and all unrelated Postgres containers remained completely untouched.
- **Recoverable Backups (`pg_dump`):**
  - `backups/pre_schema_push_disposable_p112.sql` (0 tables)
  - `backups/post_schema_push_disposable_p112.sql` (64 tables, 32 enums)
- **Prisma Schema Compatibility:** `npx prisma db push` succeeded (`EXIT=0`), creating 64 tables and 32 enums.

## 2. Real Prisma Client Verification Findings
- **`PAY-01` Resolved:** Confirmed `model Payment` (`schema.prisma:420-444`) has no `course` relation; removing `include: { course: true }` from `payment.controller.ts` and querying `tx.course.findUnique` separately resolved the fatal `PrismaClientValidationError` and passed real PostgreSQL webhook tests (`200`, `COMPLETED`, `CourseEnrollment` created).
- **`validateDatabaseTarget` Safety Guard Verified Live:** Initially rejected `ox_digital_p112_validation` and non-allowlisted ports with `Fatal: Unauthorized database name / port`. Updated `packages/database/src/index.ts:48-50` to allow port `5436` **exclusively** for `ox_digital_disposable_*` databases while keeping `5432`, production, staging, and `alsaden` strictly blocked.
- **Deferred Phase 2A Schema Constraints (Unchanged in Phase 1.12):**
  - `Payment.providerOrderId` still lacks `@@unique([provider, providerOrderId])`.
  - `Payment.amount` & `Course.price` remain `Float` (not `Decimal(12,2)`).
  - `Payment.courseId` lacks Prisma `@relation` FK to `Course`.
  - No `WebhookEvent` durable idempotency table.
