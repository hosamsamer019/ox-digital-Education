# Prisma Migration History & Drift Review

## 1. Repository Migration Folders (`packages/database/prisma/migrations/`)

10 migration directories exist in the repository (all last modified `2026-12-14`):
1. `0_init`
2. `20261001_enable_rls`
3. `20261026_processed_media`
4. `20261102_exam_lifecycle_alignment`
5. `20261102_task_7_1_institution_branch_foundation`
6. `20261104_add_accountant_role`
7. `20261104_add_must_change_password`
8. `20261105_monthly_fee_access_control`
9. `20261106_brd_subscriptions_and_teacher_ownership`
10. `20261106_institutional_accounting_core`

## 2. Live Disposable Database Migration Table Status

- Query: `SELECT to_regclass('public._prisma_migrations');`
- Result: **`NULL` (table does not exist)**.
- Live public tables: `67` (all core tables including `Collection`, `Payment`, and `SubscriptionPayment` match `schema.prisma` columns and constraints 1:1).

## 3. Critical Finding: Migration Tooling Prerequisite

Because `ox_digital_disposable_verify` has 67 tables but no `_prisma_migrations` history table, it was created via `prisma db push` or a non-Prisma SQL restore.
- Running `prisma migrate deploy` directly in Phase 2.6.3B-2 **WILL FAIL** with Prisma error `P3005` (*The database schema is not empty*).
- **Safe options for Phase 2.6.3B-2 (requires owner selection):**
  - **Option A (Recommended for Prisma workflow):** After taking a verified backup, baseline the 10 existing migrations via `prisma migrate resolve --applied <name>` (which creates `_prisma_migrations` without altering existing tables), then apply the new S-02/S-03 migration via `prisma migrate deploy`.
  - **Option B (Direct SQL on disposable DB):** After taking a verified backup, apply the additive S-02/S-03 SQL directly and validate with `prisma validate` + `prisma migrate diff`.

*Note:* No `prisma migrate` or shadow-database command was executed in Phase 2.6.3B-1 to guarantee zero database writes.
