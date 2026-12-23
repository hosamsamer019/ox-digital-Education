# Stage B — Verified Backup & Full Isolated Restore Validation Evidence

**Status:** **`PASSED` (Backup Preserved; Full Isolated Restore Validated)**

## 1. Custom-Format Backup (`pg_dump -Fc`)
- **Backup Path:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\audit-results\phase-2.6.3B-2-backups\ox_digital_disposable_verify_20261223_195425.dump`
- **Tool Version:** `pg_dump (PostgreSQL) 15.19` (inside `ox-digital-verify-postgres`)
- **Exit Code:** `0`
- **File Size:** `259,429 bytes`
- **SHA-256:** `BC476174A34B29C409F13815C9C674D8834D09551E416B69D2A7BE257985952F`
- **Archive Format:** PostgreSQL Custom Format (`PGDMP`, Dump Version `1.14-0`, `584` TOC entries)
- **Preservation:** Retained untouched on disk.

## 2. Archive Listing Validation (`pg_restore --list`)
- **Exit Code:** `0`
- **Output Lines:** `595` (`584` TOC entries covering all schemas, types/enums, tables, indexes, constraints, and sequences).

## 3. Full Isolated Restore Validation (Distinct from `--list`)
- **Temporary Validation DB Created:** `ox_digital_restore_verify_263b2` inside `ox-digital-verify-postgres` (`createdb` exit code `0`; did not touch `ox_digital_disposable_verify`, port `5436`, production, or staging).
- **Restore Command:** `pg_restore -U ox_verify -d ox_digital_restore_verify_263b2 --exit-on-error`
- **Restore Exit Code:** `0`
- **Post-Restore Object Count Verification:**

| Object Type | Source (`ox_digital_disposable_verify`) | Restored (`ox_digital_restore_verify_263b2`) | Match |
|---|---|---|---|
| Public Tables | `67` | `67` | **EXACT MATCH** |
| Public Enums | `33` | `33` | **EXACT MATCH** |
| Public Indexes | `253` | `253` | **EXACT MATCH** |
| Public Constraints | `227` | `227` | **EXACT MATCH** |

- **Temporary DB Cleanup:** `dropdb -U ox_verify ox_digital_restore_verify_263b2` exited with code `0`.
