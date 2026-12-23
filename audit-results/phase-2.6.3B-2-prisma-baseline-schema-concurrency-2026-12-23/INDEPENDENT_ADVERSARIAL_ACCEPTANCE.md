# Stage G — Independent Adversarial Acceptance Review

**Reviewer:** Separate Read-Only `research` Subagent (`Phase 2.6.3B-2 Final Adversarial Reviewer`, conversation `41df2776-8717-47d9-95fc-8cae474c2a31`)  
**Overall Verdict:** **`ACCEPTED WITH LIMITATIONS`** *(all 5 Phase 2.6.3B-2 Option 1 areas `VERIFIED CLOSED`, zero Critical or High defects)*

## Independent Per-Item Classifications

| Area | Classification | Independent Evidence |
|---|---|---|
| Prisma Schema (`schema.prisma`) | **VERIFIED CLOSED** | Confirmed ONLY `CollectionStatus.PENDING_APPROVAL` (L1442) and `Payment @@unique([provider, providerOrderId])` (L453) were added; `SubscriptionPayment.status` remains `String` and `FinancialAccessStatus` untouched. |
| New Migration SQL | **VERIFIED CLOSED** | Single new migration `20261223180000_add_pending_collection_approval_and_provider_order_unique/migration.sql` contains strictly 2 additive DDL statements (`ALTER TYPE ... ADD VALUE IF NOT EXISTS`, `CREATE UNIQUE INDEX`), zero destructive DDL. |
| Stage D Source Integration | **VERIFIED CLOSED** | Verified native `PENDING_APPROVAL` creation/transition/filtering/rendering across `collections.controller.ts`, `brdSubscription.service.ts`, `receipts.controller.ts`, and `reports.controller.ts`. |
| Stage E Real PG Concurrency Harness | **VERIFIED CLOSED** | Verified independent connections (`connection_limit=1`, distinct `pg_backend_pid()`), deterministic `makeBarrier(n)` synchronization, live identity gate, and ID-scoped parameterized `DELETE` cleanup (zero `TRUNCATE`). |
| Stage B Backup Preservation | **VERIFIED CLOSED** | Verified `ox_digital_disposable_verify_20261223_195425.dump` (`259,429` bytes) matches exact SHA-256 `BC476174A34B29C409F13815C9C674D8834D09551E416B69D2A7BE257985952F`. |

## Reviewer Residual Notes (Non-Blocking)
1. **Disposable DB vs. Production/Staging Boundary:** Real PostgreSQL tests ran as `ox_verify` (`SUPERUSER`/`BYPASSRLS`), which proves DDL, uniqueness (`23505`, PG 15 `NULLS DISTINCT`), and lock serialization, but does NOT test restricted-role RLS enforcement for production/staging.
2. **Harness Layer Scope:** Concurrency tests exercised PostgreSQL locking/constraints directly via Prisma/SQL rather than concurrent Express HTTP requests.
3. **Minor Pre-Existing Query Quirk (`listCollections`):** `GET /api/accounting/collections?status=PENDING_APPROVAL` without `includeReversed=true` still falls into the `else` branch (`where.status = 'COLLECTED'`); non-blocking for Phase 2.6.3B-2, logged in `REMAINING_RISKS.md`.
