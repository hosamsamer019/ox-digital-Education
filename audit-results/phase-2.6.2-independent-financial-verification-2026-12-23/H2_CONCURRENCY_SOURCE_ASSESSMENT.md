# Phase 2.6.2 — H-2 Idempotency & Concurrency Source Assessment

- **Source-Level Verdict:** **`PARTIALLY VERIFIED / OPEN FLAWS`**
- **Unit-Test Evidence:** Mocked Prisma + mocked `$executeRaw` (`15 / 15 PASS` — proves logical control flow ONLY, NOT PostgreSQL concurrency).
- **Real PostgreSQL Concurrency Evidence:** **`NOT TESTED`** (Phase 2.6.2 prohibits DB writes; disposable DB `127.0.0.1:5435` unavailable).

---

## 1. Verified Source-Level Concurrency Strengths
- `createCollection` (`collections.controller.ts:221-436`): Acquires `pg_advisory_xact_lock(hashtext('collection:idemp:...'))` and checks/creates `financialIdempotencyRecord` atomically inside `db.$transaction`.
- `requestReversal`, `approveCollection`, `approveSubscriptionPayment`, `requestBrdPaymentCancellation`, `reviewBrdPaymentCancellation`: All acquire transaction-scoped `pg_advisory_xact_lock` inside `$transaction`.
- `payment.controller.ts` & `stripe.webhook.ts`: Use `pg_advisory_xact_lock` + conditional `updateMany` state transitions.

## 2. Six Concrete Source-Level Concurrency Flaws Requiring Remediation
1. **`branchReceiptCounter.upsert` Runs BEFORE `idempotencyKey` Check (`brdSubscription.service.ts:871-908`):** On an idempotent retry, `branchReceiptCounter.lastSequence` is incremented and committed before `existingIdemp` returns early, creating permanent gaps in sequential branch receipt numbers.
2. **`generateReceiptNumber()` Uses `Math.random()` (`collections.controller.ts:15-19`):** Only 90,000 values/day against `@@unique([institutionId, receiptNumber])` with no collision retry loop — ~50% collision probability at ~350 collections/day causing `P2002` `500` errors.
3. **Concurrent Partial-Reversal Over-Refund Race (`collections.controller.ts:959-1008`):** `reviewReversal` locks only the individual `FinancialAdjustment` via conditional `updateMany`, NOT the parent `Collection` via `pg_advisory_xact_lock`. Two concurrent partial reversals for the same collection can both pass `sumPrior + refundAmount <= amountCollected` and over-refund.
4. **Session-Level `pg_try_advisory_lock` Over Prisma Connection Pool (`brdDailyLock.scheduler.ts:62, 299`; `monthlyFeeRestriction.scheduler.ts:39, 88`):** Separate `db.$queryRaw` calls can acquire the session lock on pooled connection A and run `pg_advisory_unlock` on pooled connection B, leaking the lock until connection A closes. Must run inside a single pinned `$transaction` (`pg_try_advisory_xact_lock`) or dedicated `pg.Client`.
5. **Missing DB Unique Constraint (`S-03`) & Stripe Refund Lock Key Drift (`stripe.webhook.ts:457`):** `Payment.providerOrderId` lacks composite `@@unique([provider, providerOrderId])`, and `charge.refunded`/`charge.dispute.created` locks on `providerOrderIds[0]` rather than canonical `resolveStripeCanonicalIds` / `withSerializedOrderKey`.
6. **`reconcileCashbox` TOCTOU (`cashbox.controller.ts:228-245`):** Checks `existingRec` outside `$transaction` before creating inside `$transaction`; concurrent submissions can collide with `P2002`.
