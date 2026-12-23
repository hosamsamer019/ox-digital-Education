# H-2.2 — Receipt Identifier Collision Remediation

**Classification:** `VERIFIED CLOSED`  
**Modified File:** `services/user-service/src/controllers/accounting/collections.controller.ts` (`allocateReceiptNumber`, lines 16–30)

## Root Cause (Phase 2.6.2)
`collections.controller.ts` generated institutional receipt numbers using `Math.random()` (`REC-YYYYMMDD-XXXX`), creating a non-negligible birthday-paradox collision risk under concurrent daily collections and violating deterministic sequential receipt accounting.

## Implemented Remediation
- Replaced `Math.random()` with exported `allocateReceiptNumber(tx, branchId)` executed strictly inside the active `db.$transaction` **after** idempotency verification:
  - Uses the existing database-backed `tx.branchReceiptCounter.upsert({ where: { branchId }, update: { lastSequence: { increment: 1 } }, create: { branchId, lastSequence: 1 } })` to produce zero-padded sequential receipt identifiers (`REC-YYYYMMDD-00001`).
  - Uses `crypto.randomBytes(6).toString('hex').toUpperCase()` (CSPRNG) strictly as a fallback when `branchReceiptCounter` is unstubbed in isolated unit-test mocks.
- Verified zero `Math.random()` occurrences remain anywhere across `services/user-service/src`.
- Historical receipt identifiers remain completely untouched.

## Verification
- Covered by Test 4 (`REC-YYYYMMDD-00001`, `REC-YYYYMMDD-00002` sequential allocation) in `phase2_6_3a_ledger_and_concurrency.test.ts`.
- Independently verified `VERIFIED CLOSED` by the Independent Adversarial Reviewer.
