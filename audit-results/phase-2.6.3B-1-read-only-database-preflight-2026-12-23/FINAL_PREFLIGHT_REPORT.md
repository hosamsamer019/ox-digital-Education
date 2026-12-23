# Phase 2.6.3B-1 — Read-Only Database Preflight Report (S-02, S-03 & PostgreSQL Concurrency)

**Project:** OX-DIGITAL Education  
**Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Branch / HEAD:** `main` @ `1a0f96525a066ecf8e5cc7e9f801b07c225574e7` (unchanged; zero Git mutations)  
**Date:** 2026-12-23  
**Final Overall Status:** **`PARTIALLY READY — BLOCKED ITEMS IDENTIFIED`**

---

## 1. Executive Summary

A strictly read-only preflight (`PGOPTIONS="-c default_transaction_read_only=on"`, `BEGIN TRANSACTION READ ONLY`) was executed against the explicitly authorized local disposable PostgreSQL instance (`127.0.0.1:5435`, `ox_digital_disposable_verify`, role `ox_verify`, container `ox-digital-verify-postgres`).

- **Zero** database writes, schema edits, migrations, backups, restores, `.env` changes, container mutations, or Git mutations occurred.
- **Database Identity Gate:** **PASSED** (`ox_digital_disposable_verify`, `ox_verify`, `public`, PostgreSQL `15.19`, `transaction_read_only = on`).
- **S-02 (`CollectionStatus.PENDING_APPROVAL`):** **READY FOR ADDITIVE ENUM MIGRATION** on the disposable target (`0` existing `Collection` rows; zero data ambiguity).
- **S-03 (`Payment` `@@unique([provider, providerOrderId])`):** **READY FOR ADDITIVE UNIQUE CONSTRAINT** on the disposable target (`0` existing `Payment` rows; `0` duplicates; `0` empty strings).
- **Single Migration-Tooling Blocker Identified:** `public._prisma_migrations` **does not exist** on `ox_digital_disposable_verify` despite 67 tables already existing (the disposable DB was initialized via `prisma db push` or a schema dump). Consequently, `prisma migrate deploy` would fail with `P3005` unless the existing 10 migrations are baselined first (`prisma migrate resolve --applied`) or the additive SQL is applied via a separately approved migration procedure.

---

## 2. Decision Gate Summary (Section 12)

### S-02 (`CollectionStatus.PENDING_APPROVAL`)
- **Technical necessity:** Required to close the remaining `PARTIALLY CLOSED` gap on `L-03` so `listCollections` and raw SQL queries natively distinguish pending collections from confirmed `COLLECTED` rows.
- **Data readiness (disposable DB):** `READY` (`0` rows in `Collection`, `0` in `SubscriptionPayment`, `0` Collection audit events).
- **Migration complexity:** Low (single additive `ALTER TYPE "CollectionStatus" ADD VALUE IF NOT EXISTS 'PENDING_APPROVAL';`, non-blocking in PostgreSQL 15).
- **Risks:** PostgreSQL cannot `DROP VALUE` from an enum directly; rollback is fix-forward or type recreation. Production/staging must be preflighted separately before rollout (never bulk-update legacy `COLLECTED` rows).
- **Backup requirements:** Custom-format `pg_dump` via `docker exec ox-digital-verify-postgres pg_dump -Fc` + SHA-256 + `pg_restore --list` before execution.
- **Safe to authorize for disposable DB?** **YES**, after resolving the `_prisma_migrations` baseline strategy in Phase 2.6.3B-2.

### S-03 (`Payment` `@@unique([provider, providerOrderId])`)
- **Technical necessity:** Required to close the remaining `PARTIALLY CLOSED` gap on `H-2.6` with engine-level uniqueness against concurrent provider-order races.
- **Data readiness (disposable DB):** `READY FOR ADDITIVE UNIQUE CONSTRAINT` (`0` `Payment` rows, `0` duplicates, `0` empty/whitespace order IDs).
- **Migration complexity:** Low (additive `CREATE UNIQUE INDEX "Payment_provider_providerOrderId_key" ON "Payment"("provider", "providerOrderId");`). PostgreSQL 15 default `NULLS DISTINCT` preserves multiple `NULL` `providerOrderId` rows safely.
- **Risks:** None on the empty disposable DB; production/staging must run the same duplicate preflight query first.
- **Rollback/fix-forward:** Standard `DROP INDEX` cleanly reverses the unique index if ever needed.
- **Safe to authorize for disposable DB?** **YES**, after resolving the `_prisma_migrations` baseline strategy in Phase 2.6.3B-2.

### Real PostgreSQL Concurrency Testing
- **Database availability:** **AVAILABLE** (`127.0.0.1:5435`, container `ox-digital-verify-postgres` Up 2 hours).
- **Identity verification:** **PASSED** (`ox_digital_disposable_verify` / `ox_verify` / `public`).
- **Backup readiness:** **READY** (`pg_dump` 15.19 & `pg_restore` 15.19 verified inside container; `213.57 GB` free on `D:`).
- **Isolation readiness:** **READY** (dedicated disposable container & volume `ox-digital-verify-postgres_data`; port 5436 untouched).
- **Test harness readiness:** **DESIGNED (NOT EXECUTED)** — complete 11-scenario multi-connection plan documented in `POSTGRESQL_CONCURRENCY_TEST_PLAN.md`.

---

## 3. Stop Gate

Execution has **STOPPED** per Section 12. Waiting for explicit owner approval before Phase 2.6.3B-2.
