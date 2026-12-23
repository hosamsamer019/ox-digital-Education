# GRANT & Privilege Security Review

## 1. GRANT Statements in `20261001_enable_rls/migration.sql` (Lines 43–52)

| Statement | Grantee | Privilege | Necessary? | Privilege Expansion? | Effect on `ox_digital_disposable_verify` |
|---|---|---|---|---|---|
| `GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;` (guarded by `IF EXISTS`) | `service_role` | `ALL` on `public` tables | Only on Supabase where `service_role` is the backend API role | Broad (`ALL` on all tables, not least-privilege), though Supabase `service_role` already has `BYPASSRLS` | **No-op** (`service_role` role does not exist) |
| `GRANT ALL ON ALL TABLES IN SCHEMA public TO postgres;` (guarded by `IF EXISTS`) | `postgres` | `ALL` on `public` tables | Redundant for PostgreSQL superuser `postgres` | None (superuser already holds all privileges) | **No-op** (`postgres` role does not exist) |

## 2. PUBLIC / Unintended Role Check
- Neither `20261001_enable_rls` nor `20261026_processed_media` grants any privilege to `PUBLIC`, `anon`, `authenticated`, or any unintended role.
- Live `information_schema.role_table_grants` on `ox_digital_disposable_verify` confirms **0** non-owner / `PUBLIC` table grants across all 28 target tables.

## 3. Ownership & `BYPASSRLS` Assessment
- On `ox_digital_disposable_verify`, `ox_verify` has `rolsuper = true`, `rolbypassrls = true`, and owns all 67 tables.
- **Security model note:** Because `ox_verify` (and Supabase `service_role`/`postgres`) bypasses RLS, RLS on these 28 tables **does NOT enforce tenant isolation for backend Prisma queries** — it only blocks unprivileged direct-SQL / PostgREST `anon` roles. Application-layer authorization and `institutionId` scoping remain the sole tenant boundary.
