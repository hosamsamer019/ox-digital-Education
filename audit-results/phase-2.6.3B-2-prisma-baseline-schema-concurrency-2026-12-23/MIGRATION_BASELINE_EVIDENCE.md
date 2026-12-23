# Stage B — Controlled Prisma Migration Baseline Evidence

**Status:** **`PASSED`**  
**Prisma CLI:** `5.22.0` (`@prisma/client 5.22.0`)  
**Target:** `ox_digital_disposable_verify` (`127.0.0.1:5435`, schema `public`, role `ox_verify`)

- Executed `npx prisma migrate resolve --applied <migration_name>` sequentially in exact chronological order for all 10 `VERIFIED FULLY APPLIED` migrations after Stage A RLS reconciliation.
- Every command exited with code `0` (`Migration <name> marked as applied.`).
- Zero historical migration SQL was executed during baselining; zero schema objects or seed rows changed.
- Post-baseline `npx prisma migrate status`: `10 migrations found in prisma/migrations — Database schema is up to date!`.
- Verified live `_prisma_migrations` table contained exact 10 rows with matching SHA-256 checksums (`applied_steps_count = 0`, `finished_at IS NOT NULL`, `rolled_back_at IS NULL`) prior to Stage C.
