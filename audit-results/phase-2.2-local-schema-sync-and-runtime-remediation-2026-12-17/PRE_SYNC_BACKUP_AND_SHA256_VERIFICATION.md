# Phase 2.2 — Pre-Sync Backup and SHA-256 Verification

**Date:** 2026-12-17  
**Verdict:** **`DATABASE BACKUP: VERIFIED`**

---

| Property | Verified Value |
| :--- | :--- |
| Backup Format | PostgreSQL Custom Format (`pg_dump -Fc`) |
| Backup File Path | `audit-results/phase-2.2-local-schema-sync-and-runtime-remediation-2026-12-17/backups/ox_digital_disposable_verify_pre_p22_20261217_205212.dump` |
| File Size | `245,971` bytes |
| SHA-256 Hash | `32D1FC1B13FF7D46A041B89F61FFAE4DCBB85B1B7F3CACB8339E2375C819A62B` |
| Target Database | `ox_digital_disposable_verify` (`127.0.0.1:5435`, PostgreSQL `15.19`) |
| `pg_restore --list` Exit Code | **`0`** (`571` archive entries verified readable in `logs/pg_restore_list.log`) |
| Live Restore Test Executed? | **NO** (per Section 4 — backup preserved intact) |
