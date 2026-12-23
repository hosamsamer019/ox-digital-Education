# Prisma Migration History After Phase 2.6.3B-2

**`npx prisma migrate status`:** `11 migrations found in prisma/migrations — Database schema is up to date!`

Verified directly from live `public._prisma_migrations` on `ox_digital_disposable_verify` (`127.0.0.1:5435`):

| # | `migration_name` | Checksum (first 16 hex) | `applied_steps_count` | `finished_at IS NOT NULL` | `rolled_back_at IS NULL` |
|---|---|---|---|---|---|
| 1 | `0_init` | `d023d8f1ed135a2d` | `0` (baselined) | `true` | `true` |
| 2 | `20261001_enable_rls` | `1a52957640849e73` | `0` (baselined after Stage A) | `true` | `true` |
| 3 | `20261026_processed_media` | `f74ed2697b2aa76c` | `0` (baselined after Stage A) | `true` | `true` |
| 4 | `20261102_exam_lifecycle_alignment` | `492cff6fa7c9162c` | `0` (baselined) | `true` | `true` |
| 5 | `20261102_task_7_1_institution_branch_foundation` | `96a619d4edf34980` | `0` (baselined) | `true` | `true` |
| 6 | `20261104_add_accountant_role` | `c8273c3ee9613c82` | `0` (baselined) | `true` | `true` |
| 7 | `20261104_add_must_change_password` | `0e8d5a7cc2999878` | `0` (baselined) | `true` | `true` |
| 8 | `20261105_monthly_fee_access_control` | `b18b0fe83d3aad80` | `0` (baselined) | `true` | `true` |
| 9 | `20261106_brd_subscriptions_and_teacher_ownership` | `e25b97e6154adb47` | `0` (baselined) | `true` | `true` |
| 10 | `20261106_institutional_accounting_core` | `d43dc3287c5890f9` | `0` (baselined) | `true` | `true` |
| 11 | `20261223180000_add_pending_collection_approval_and_provider_order_unique` | `1055e6e8a42859d5` | `1` (deployed) | `true` | `true` |
