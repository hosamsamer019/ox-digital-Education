# Recovery, Reconciliation & Fix-Forward Plan

## 1. Stage C Reconciliation Plan (Requires Owner Approval)

### Option 1 — In-Place RLS Reconciliation + Prisma Baseline (Preserves Existing Disposable Data)
1. Re-verify `ox_digital_disposable_verify` identity and confirm Stage B backup hash (`BC476174A34B29C409F13815C9C674D8834D09551E416B69D2A7BE257985952F`).
2. Execute the full idempotent `packages/database/prisma/migrations/20261001_enable_rls/migration.sql` (27 tables + `DO $$` grant block) and line 66 of `20261026_processed_media/migration.sql` (`ALTER TABLE IF EXISTS "ProcessedMedia" ENABLE ROW LEVEL SECURITY;`) on `ox_digital_disposable_verify`.
3. Verify `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND relrowsecurity = true;` returns `28`.
4. Confirm `ox_verify` (table owner, `relforcerowsecurity = false`) retains full test access.
5. Run `npx prisma migrate resolve --applied <name>` in chronological order for all 10 now-`VERIFIED FULLY APPLIED` migrations, then proceed to Stages D–I.

### Option 2 — Clean Disposable Rebuild via `prisma migrate deploy` (Recommended for Highest Migration-Chain Assurance)
1. Retain the verified Stage B backup (`ox_digital_disposable_verify_20261223_195425.dump`) untouched.
2. Create a clean empty disposable DB (or drop/recreate `ox_digital_disposable_verify` under explicit owner approval).
3. Run `npx prisma migrate deploy` so all 10 historical migrations execute natively and populate `_prisma_migrations` cleanly, then proceed to Stages D–I.

## 2. Recovery & Fix-Forward Strategy (Once S-02 & S-03 Are Applied)
- **Full Database Restore (Destructive to Post-Backup Writes):** Restore `ox_digital_disposable_verify_20261223_195425.dump` using `pg_restore -U ox_verify -d <target_db> --clean --if-exists --exit-on-error`. Because full restore overwrites subsequent test/data changes, treat it as a separately controlled recovery action.
- **S-02 Fix-Forward Strategy:** PostgreSQL cannot remove enum values via `ALTER TYPE ... DROP VALUE`. Normal rollback is fix-forward (stop application writes of `PENDING_APPROVAL`).
- **S-03 Rollback:** Cleanly reversible via `DROP INDEX IF EXISTS "Payment_provider_providerOrderId_key";`.
