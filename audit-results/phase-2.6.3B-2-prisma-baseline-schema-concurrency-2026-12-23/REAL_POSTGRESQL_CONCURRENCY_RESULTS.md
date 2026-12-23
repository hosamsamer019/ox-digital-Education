# Stage E — Real PostgreSQL 15.19 Multi-Connection Concurrency Results

**Database Identity Verified on Every Connection:** `ox_digital_disposable_verify` (`127.0.0.1:5435`, role `ox_verify`, PostgreSQL `15.19`)  
**Connection Isolation:** Separate `PrismaClient` per worker with `connection_limit=1`, verified distinct `pg_backend_pid()` on every competing connection.  
**Synchronization:** Deterministic `Promise` barrier (`makeBarrier(n)`), zero `setTimeout` races.  
**Overall Result:** **`11 / 11 PASSED` (`EXIT=0`)** | **Leaked Advisory Locks:** `0` | **Post-Cleanup Seed Rows:** Exact `15` pre-existing rows intact.

| # | Scenario | Independent PG PIDs | Result | Verified PostgreSQL Outcome |
|---|---|---|---|---|
| 1 | **Duplicate Collection Idempotency (`H-2.1` + `S-02`)** | `632`, `633` | **PASS** | Exactly `1` `Collection` created with `status = 'PENDING_APPROVAL'`, `BranchReceiptCounter.lastSequence = 1`; 2nd connection blocked on `pg_advisory_xact_lock` then replayed. |
| 2 | **Idempotency Key Payload Conflict (`H-2.1`)** | `634` | **PASS** | `mismatchDetected = true`, `lastSequence = 1` unchanged. |
| 3 | **Concurrent Receipt Counter Allocation (`H-2.2`)** | `635`, `637`, `636`, `639`, `638` (5 conns) | **PASS** | 5 strictly unique sequential numbers allocated: `[2, 3, 4, 5, 6]` (0 collisions). |
| 4 | **Duplicate Receipt Prevention (`H-2.2`)** | `641`, `640` | **PASS** | 1 winner; 2nd rejected by PostgreSQL unique constraint with SQLSTATE `23505`. |
| 5 | **Two Simultaneous Reversals on One Parent Collection (`H-2.3`)** | `643`, `642` | **PASS** | Serialized by `pg_advisory_xact_lock('collection:reversal:' || id)`: `adj1` approved (`200`), `adj2` rejected (`EXCEEDS_ELIGIBLE_BALANCE`). |
| 6 | **Cashbox Non-Negative Floor Under Competing Debits (`L-04`)** | `644`, `645` | **PASS** | Two competing `150` debits on `200` balance: 1 succeeded (`finalBalance = 50`), 1 rejected (`INSUFFICIENT_CASHBOX_BALANCE`), never negative. |
| 7 | **BRD Cancellation Racing with Generic Collection Approval (`L-01` + `L-02`)** | `646`, `647` | **PASS** | Mirrored Collection transitioned to `REVERSED`; generic approval blocked (`BRD_APPROVAL_REQUIRED`). |
| 8 | **Concurrent Cashbox Reconciliation Serialization (`H-2.5`)** | `648`, `649` | **PASS** | Serialized by `pg_advisory_xact_lock`; Accountant overwrite rejected (`RECONCILIATION_IMMUTABLE_FOR_ACCOUNTANT`), Manager update succeeded (`rowCount = 1`). |
| 9 | **Scheduler Transaction-Scoped Advisory Lock Contention & Release (`H-2.4`)** | `650`, `651` | **PASS** | `firstAcquire = true`, `competingAcquireWhileHeld = false`, injected error rolled back Conn 1 and `acquireAfterRollback = true`; `pg_locks` advisory count = `0`. |
| 10 | **Provider-Scoped Duplicate Order + PG 15 `NULLS DISTINCT` (`H-2.6` + `S-03`)** | `652`, `653` | **PASS** | Same-provider `('paymob', ord)` duplicate rejected with PG `23505`; cross-provider `('fawry', ord)` allowed (`true`); two `('paymob', NULL)` rows both allowed (`true`). |
| 11 | **Transaction Rollback After Injected Mid-Operation Failure** | `654` | **PASS** | `beforeBal = 50`, `afterBal = 50`, `partialRowsRemaining = 0`. |

## Cleanup Verification
All synthetic fixtures (`runTag`-scoped `institutionId`, `branchId`, `cashboxId`, `userId`) were deleted cleanly via parameterized `DELETE` statements (zero `TRUNCATE`). Post-cleanup verification confirmed `Collection = 0`, `Payment = 0`, and all `15` pre-existing seed rows (`User = 7`, `Institution = 1`, `Branch = 1`, `Course = 1`, `Lesson = 1`, `CourseEnrollment = 1`, `StudentTeacher = 1`, `StudentMonthlySubscription = 1`, `ProcessedMedia = 1`) completely untouched.
