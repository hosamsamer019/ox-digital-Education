# Phase 2.6.3A — Independent Adversarial Review

**Reviewer:** Separate Read-Only `research` Subagent (`Phase 2.6.3A Independent Adversarial Reviewer`, conversation `c16a4bff-bcab-424c-b234-836bb7ac907e`)  
**Review Rounds:** 2 (Initial Adversarial Challenge -> Remediation of 6 Caught Issues -> Independent Re-Verification)  
**Final Independent Verdict:** **`ACCEPTED WITH LIMITATIONS`**

---

## Round 1 — Initial Adversarial Challenge (Verdict: `NOT ACCEPTED`)
The independent reviewer inspected all modified source files directly and discovered 6 concrete, non-schema-blocked issues that were NOT caught by the initial implementation pass:
1. **[L-03 — High]** `receiptPdf.service.ts:105,148-152` ignored `receipt.isPendingApproval` and still printed `OFFICIAL FINANCIAL RECEIPT` and green `CONFIRMED / COLLECTED` on pending PDFs.
2. **[L-03 — High]** `collections.controller.ts:485-519` called `persistReceiptPdf(fullReceipt)` and dispatched `onCollectionConfirmed` / `onReceiptReady` even when `userRole === 'ACCOUNTANT'`, freezing an unapproved PDF in write-once disk storage.
3. **[L-03 — Medium]** `getReceiptDetails` (`receipts.controller.ts:31-139`) omitted `isPendingApproval` / `effectiveStatus` from its JSON response.
4. **[H-2.6 — Low/Medium]** `payment.controller.ts:366-387` FAILED webhook branch omitted `provider: providerName.toLowerCase()` in `findFirst` and fallback `updateMany`.
5. **[H-2.1 — Low/Medium]** `brdSubscription.service.ts:870-900` ran the idempotency check after the `for (const m of months)` loop, causing post-approval retries to throw `Month X/Y is already paid` instead of replaying the cached response.
6. **[L-04 — Low/Medium]** `reviewReversal` needed to skip Cashbox debit if reversing an unapproved Accountant collection whose Cashbox credit was deferred, and return HTTP `409 INSUFFICIENT_CASHBOX_BALANCE` (not `500`) on floor breach.

---

## Round 2 — Independent Re-Verification (Verdict: `ACCEPTED WITH LIMITATIONS`)
After all 6 issues were remediated and re-verified with `tsc --noEmit` (0 errors) and Vitest (21/21 pass), the independent reviewer re-inspected every updated file and confirmed `packages/database/prisma/schema.prisma` remained completely untouched (`LastWriteTime: 2026-12-16 17:33:08`).

### Final Independent Classifications

| ID | Classification | Verified Source Evidence |
|---|---|---|
| **L-01** | **VERIFIED CLOSED** | `brdSubscription.service.ts:1416-1640` — atomic cancellation reverses mirrored `[BRD_PAYMENT:<id>]` Collection, allocations, and Cashbox (when `CONFIRMED && CASH`), preserving original records. |
| **L-02** | **VERIFIED CLOSED** | `collections.controller.ts:1207-1213` — `approveCollection` blocks `[BRD_PAYMENT:` collections with `409 BRD_APPROVAL_REQUIRED`. |
| **L-03** | **PARTIALLY CLOSED** | `receiptPdf.service.ts:16,105-111,156-163`, `collections.controller.ts:473-526`, `receipts.controller.ts:99-124,159-160`, `reports.controller.ts:15-49,100-131,364-367` — all app-layer defects resolved; residual bounded strictly by `S-02` (`BLOCKED BY SCHEMA APPROVAL`). |
| **L-04** | **VERIFIED CLOSED** | `brdSubscription.service.ts:1551-1565`, `collections.controller.ts:1098-1155,1191-1197` — atomic `currentBalance: { gte }` floor returning `409 INSUFFICIENT_CASHBOX_BALANCE` + deferred-credit check on unapproved collections. |
| **H-2.1** | **VERIFIED CLOSED** | `collections.controller.ts:220-259`, `brdSubscription.service.ts:791-822` — locked idempotency + SHA-256 `requestHash` (`409`) before month loop and receipt counter allocation. |
| **H-2.2** | **VERIFIED CLOSED** | `collections.controller.ts:16-30` — zero `Math.random()` across `services/user-service/src`; DB-backed `branchReceiptCounter.upsert` + CSPRNG fallback. |
| **H-2.3** | **VERIFIED CLOSED** | `collections.controller.ts:999-1033` — `pg_advisory_xact_lock` on parent Collection inside `$transaction` before prior-reversal summation. |
| **H-2.4** | **VERIFIED CLOSED** | `brdDailyLock.scheduler.ts:71-282`, `monthlyFeeRestriction.scheduler.ts:40-86` — transaction-scoped `pg_try_advisory_xact_lock` inside pinned `$transaction`; zero pooled session locks remain. |
| **H-2.5** | **VERIFIED CLOSED** | `cashbox.controller.ts:198-302` — atomic `$transaction` with `pg_advisory_xact_lock`, immutability guard (`409`), shift aggregation, upsert, and audit event. |
| **H-2.6** | **PARTIALLY CLOSED** | `payment.controller.ts:114-129,203-210,320-327,366-387` — normalized `providerOrderId` + `provider`-scoped PAID, REFUNDED, and FAILED branches; residual bounded strictly by `S-03` (`BLOCKED BY SCHEMA APPROVAL`). |
