# Phase 2.6.3A — Mocked Concurrency Evidence

**Test File:** `services/user-service/test/phase2_6_3a_ledger_and_concurrency.test.ts`  
**Evidence Tier:** Deterministic Unit & Deferred-Promise Mocked Concurrency *(NOT real PostgreSQL integration proof)*

## 1. Serialized Idempotency Barrier (`H-2.1` + `H-2.2` + `L-03`)
- **Mechanism:** Test 6 uses an explicit `Promise` barrier (`firstEntered` / `releaseFirst`) and simulated advisory lock queue (`lockHeld` / `waiters`) inside `mockExecuteRaw` rather than `setTimeout` timing races.
- **Scenario:** Two concurrent `createCollection` requests arrive simultaneously with identical `idempotencyKey: 'conc-key-1'` and payload `{ studentId: 'stu-1', amount: 250, paymentMethod: 'CASH' }` from `ACCOUNTANT`.
- **Verified Assertions:**
  - Both requests resolve with HTTP `201` returning the same canonical collection result.
  - `mockBranchCounterUpsert` is invoked **exactly once** (`toHaveBeenCalledTimes(1)`) — zero wasted receipt numbers.
  - `mockCollectionCreate` is invoked **exactly once** (`toHaveBeenCalledTimes(1)`).
  - `mockCashboxUpdate` is invoked **zero times** (`not.toHaveBeenCalled()`), confirming deferred Cashbox credit for Accountant entry.

## 2. Scheduler Overlap & Advisory Lock Guard (`H-2.4`)
- **Scenario A (Multi-Replica Lock Contention — Test 5):** `pg_try_advisory_xact_lock` returns `[{ acquired: false }]`; `executeRestrictionEvaluationCycle` returns `{ ran: false, reason: 'DISTRIBUTED_LOCK_HELD' }` without querying or mutating students.
- **Scenario B (Concurrent In-Process Overlap — Test 6):** Two concurrent `executeRestrictionEvaluationCycle` calls launch via a deferred-promise barrier (`schedStarted`). The first completes (`ran: true`), while the second immediately exits (`ran: false, reason: 'LOCAL_OVERLAP_PREVENTED'`).

## 3. Reversal Parent-Collection Locking & Over-Reversal Guard (`H-2.3`)
- **Scenario (Test 5):** `reviewReversal` acquires `pg_advisory_xact_lock` (`$executeRaw`) inside `$transaction` before summing `priorApproved` (`200` + `200` > `300`) and rejects the over-reversal before mutating balances.

## 4. Cashbox Reconciliation Atomic Locking (`H-2.5`)
- **Scenario (Test 5):** `reconcileCashbox` executes `$executeRaw` (`pg_advisory_xact_lock`) inside `$transaction` and blocks an Accountant attempting to overwrite an existing discrepancy (`409`).

## 5. Explicit Disclaimer
These deterministic mocked tests verify lock acquisition order, transaction scoping, idempotency replay, and error rollback in application code. Real PostgreSQL lock contention, deadlock behavior, and `READ COMMITTED` / `SERIALIZABLE` isolation verification require a separately authorized test phase against an isolated disposable PostgreSQL instance.
