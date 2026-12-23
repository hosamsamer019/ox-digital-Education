# H-2.4 — Advisory Lock Connection Safety

**Classification:** `VERIFIED CLOSED`  
**Modified Files:**
- `services/user-service/src/jobs/brdDailyLock.scheduler.ts` (`runBrdDailyLockEvaluation`, lines 71–282)
- `services/user-service/src/jobs/monthlyFeeRestriction.scheduler.ts` (`executeRestrictionEvaluationCycle`, lines 40–86)

## Root Cause (Phase 2.6.2)
Both schedulers previously acquired session-level `pg_try_advisory_lock(...)` via a standalone `db.$queryRaw` call and released it later via a separate `db.$queryRaw(SELECT pg_advisory_unlock(...))`. With Prisma's connection pool, those two queries are NOT guaranteed to run on the same underlying PostgreSQL connection, which could leak locks indefinitely on pooled connections or fail to unlock on exceptions.

## Implemented Remediation
- Eliminated ALL session-level `pg_try_advisory_lock` and `pg_advisory_unlock` calls across `services/user-service/src`.
- Both schedulers now wrap the lock acquisition AND the entire protected evaluation workload inside a single pinned `db.$transaction(async (tx) => { ... }, { maxWait: 10000, timeout: 60000 })`:
  - Acquires `SELECT pg_try_advisory_xact_lock(hashtext(...)) AS locked` on `tx`.
  - If not acquired, returns `{ skipped: true }` / `{ ran: false, reason: 'DISTRIBUTED_LOCK_HELD' }` immediately.
  - Because `pg_try_advisory_xact_lock` is transaction-scoped, PostgreSQL guarantees acquisition, protected work, and automatic release on commit or rollback/exception ALWAYS occur on the exact same physical connection with zero lock leaks.
- Local in-process overlap guard (`isJobRunning` / `isRunning`) is also preserved in `try ... finally`.

## Verification
- Covered by Test 5 (`DISTRIBUTED_LOCK_HELD` skip) and Test 6 (concurrent invocation `LOCAL_OVERLAP_PREVENTED`) in `phase2_6_3a_ledger_and_concurrency.test.ts`.
- Independently verified `VERIFIED CLOSED` by the Independent Adversarial Reviewer (zero session-level advisory locks remain).
- *Note:* Real multi-replica PostgreSQL lock contention remains untested (prohibited in Phase 2.6.3A).
