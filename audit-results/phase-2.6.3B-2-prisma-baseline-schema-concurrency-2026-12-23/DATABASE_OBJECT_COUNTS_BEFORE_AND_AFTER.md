# Database Object Counts Before and After (`ox_digital_disposable_verify`)

| Object Type | Before Option 1 | After Option 1 | Delta & Exact Reason |
|---|---|---|---|
| Public Tables | `67` | `68` | `+1` (`_prisma_migrations` created by Stage B baselining) |
| Public Enums | `33` | `33` | `0` (`CollectionStatus` gained 4th label `PENDING_APPROVAL`) |
| Public Indexes | `253` | `255` | `+2` (`_prisma_migrations_pkey` + `Payment_provider_providerOrderId_key`) |
| Public Constraints | `227` | `228` | `+1` (`_prisma_migrations_pkey`) |
| Tables with RLS Enabled (`relrowsecurity = true`) | `0` | `28` | `+28` (Stage A: exact 27 tables from `20261001_enable_rls` + `ProcessedMedia`) |
| Tables with `FORCE ROW LEVEL SECURITY` | `0` | `0` | `0` (matches original migration intent) |
| Applied `_prisma_migrations` Rows | `0` (absent) | `11` | `+11` (10 baselined + 1 deployed S-02/S-03 migration) |
| Leaked Advisory Locks (`pg_locks`) | `0` | `0` | `0` |
| Pre-Existing Synthetic Seed Rows | `15` | `15` | `0` (100% preserved) |
