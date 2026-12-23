# RLS Policy & Role Audit (`ox_digital_disposable_verify`)

## 1. Live PostgreSQL Roles (`pg_roles`)

| Role | `rolsuper` | `rolbypassrls` | `rolcreaterole` | `rolcreatedb` | `rolcanlogin` | Memberships |
|---|---|---|---|---|---|---|
| `ox_verify` | `true` | `true` | `true` | `true` | `true` | None |

*(No other non-system roles exist in `ox-digital-verify-postgres`. Neither `postgres`, `service_role`, `anon`, nor `authenticated` exists on this disposable instance.)*

## 2. Live RLS Policies (`pg_policies`)
- Total policies across `public`: **`0`**.
- **Security Implication:** Enabling RLS without policies enforces PostgreSQL's **default-deny** behavior for any non-owner, non-superuser role lacking `BYPASSRLS`.
  - In Supabase (the original design target of `20261001_enable_rls`), this intentionally blocks PostgREST `anon` and `authenticated` roles from directly querying tables while allowing backend services connecting as `service_role` or `postgres` to continue operating.
  - Because **0 policies** exist, **PostgreSQL RLS does NOT enforce row-level tenant isolation** between institutions or branches; tenant isolation is enforced solely by application-layer Prisma `where: { institutionId, branchId }` predicates.
- **Note on Remaining 39 Tables:** The 39 tables added after `20261026_processed_media` (including `Collection`, `Cashbox`, `SubscriptionPayment`, `Institution`, `Branch`) do NOT have `ENABLE ROW LEVEL SECURITY` in any migration. If Supabase PostgREST is ever exposed in production, those newer tables would require separate RLS review.
