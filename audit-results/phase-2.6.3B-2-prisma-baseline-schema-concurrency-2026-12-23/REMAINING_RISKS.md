# Remaining Risks & Limitations (Post-Option-1 Acceptance)

| Risk ID | Severity | Status | Description |
|---|---|---|---|
| **R-01** | **Medium** | **ENVIRONMENT BOUNDARY** | All real PostgreSQL verification ran on disposable DB `ox_digital_disposable_verify` as `ox_verify` (`SUPERUSER`/`BYPASSRLS`). Production and staging environments remain **unverified** and require their own pre-migration duplicate/pending/role-RLS preflight before rollout. |
| **R-02** | **Low** | **KNOWN QUIRK** | `GET /api/accounting/collections?status=PENDING_APPROVAL` in `collections.controller.ts` (L596–603) without `includeReversed=true` still defaults to `where.status = 'COLLECTED'`. Safe (excludes pending from default collected list), but UI callers explicitly filtering for `PENDING_APPROVAL` will need a 1-line query-param refinement in a future pass. |
| **R-03** | **Low** | **WINDOWS TOOLING** | `npx prisma generate` updated TypeScript/JS client definitions cleanly (`CollectionStatus.PENDING_APPROVAL` live), then encountered a Windows `EPERM` file lock on the already-identical `query_engine-windows.dll.node` binary (likely held by another running local Node process). Restarting any local Node server and running `npx prisma generate` clears this cleanly. |
| **R-04** | **Low** | **OUT OF SCOPE** | Google Drive Service Account credential provisioning (Phase 2.5.2B) and real payment gateway testing remain postponed per owner instruction. |
