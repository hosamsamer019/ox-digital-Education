# S-02 — `CollectionStatus.PENDING_APPROVAL` Data Preflight

**Classification (Disposable Target `ox_digital_disposable_verify`):** **`READY FOR ADDITIVE ENUM MIGRATION`** *(subject to `_prisma_migrations` baseline in Phase 2.6.3B-2)*

## 1. Live Database Evidence (Read-Only)
- Current PostgreSQL enum `CollectionStatus`: `COLLECTED (1)`, `DEPOSITED (2)`, `REVERSED (3)`.
- `Collection` rows grouped by status: **0 rows** (`0` `COLLECTED`, `0` `DEPOSITED`, `0` `REVERSED`).
- BRD mirrored collections (`notes LIKE '%[BRD_PAYMENT:%'`): **0 rows**.
- Unallocated `COLLECTED` rows: **0 rows**.
- `FinancialAuditEvent` rows for `Collection`: **0 rows**.
- `SubscriptionPayment` rows: **0 rows**.

## 2. Assessment Against Required Questions
1. **Is the enum addition technically required?** **Yes.** Without `PENDING_APPROVAL`, unapproved Accountant collections and mirrored BRD payments must be stored as `status = 'COLLECTED'`, forcing every reporting/receipt/list query to cross-join `FinancialAuditEvent` and `SubscriptionPayment` (and leaving `listCollections` / external SQL queries exposed to treating pending entries as confirmed revenue).
2. **Which existing records could be affected?** On `ox_digital_disposable_verify`, **0 rows**. On any non-empty production/staging database, historical approved `COLLECTED` rows must remain `COLLECTED`; only rows with `COLLECTION_RECORDED_PENDING_APPROVAL` and no `COLLECTION_APPROVED` event (or mirrored `SubscriptionPayment.status = 'PENDING_APPROVAL'`) are pending.
3. **Can pending records be identified reliably / are any ambiguous?** On `ox_digital_disposable_verify`, there are 0 rows (zero ambiguity). On legacy non-empty databases, pre-Phase-2.6.1 rows created by Accountants before `COLLECTION_RECORDED_PENDING_APPROVAL` audit events existed cannot be distinguished by `cashierUserId` alone — therefore **no bulk data update** should ever be run without explicit owner review of legacy rows.
4. **Would an additive enum migration be sufficient?** **Yes** on the disposable target (no data migration required because 0 rows exist).
5. **Exact application code to update AFTER S-02 is added (in Phase 2.6.3B-2):**
   - `collections.controller.ts`: `createCollection` sets `status: userRole === 'ACCOUNTANT' ? 'PENDING_APPROVAL' : 'COLLECTED'`; `approveCollection` transitions `PENDING_APPROVAL -> COLLECTED` atomically (`updateMany({ where: { id, status: 'PENDING_APPROVAL' } })`); `listCollections` exposes status cleanly.
   - `brdSubscription.service.ts`: `recordSubscriptionPayment` creates mirrored `Collection` with `status: 'PENDING_APPROVAL'`; `approveSubscriptionPayment` transitions mirrored `Collection` to `COLLECTED`.
   - `reports.controller.ts` & `receipts.controller.ts`: check `collection.status === 'PENDING_APPROVAL'` natively (keeping audit-event fallback for backward compatibility).
6. **Rollback / Fix-Forward Considerations:** PostgreSQL does not support `ALTER TYPE ... DROP VALUE`. Rollback requires either fix-forward (stopping application code from writing `PENDING_APPROVAL`) or restoring the pre-migration `pg_dump` backup.
