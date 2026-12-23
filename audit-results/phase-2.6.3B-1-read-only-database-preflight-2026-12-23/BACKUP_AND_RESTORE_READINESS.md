# Backup & Restore Readiness Plan (NO EXECUTION IN PHASE 2.6.3B-1)

**No backup was created and no restore was executed in Phase 2.6.3B-1.**

## 1. Verified Local Environment Readiness

| Check | Observed State |
|---|---|
| Container | `ox-digital-verify-postgres` (`postgres:15-alpine`, running, `127.0.0.1:5435->5432/tcp`) |
| Volume | `ox-digital-verify-postgres_data` (`local`) |
| Host Windows `psql`/`pg_dump`/`pg_restore` | Not in Windows `PATH` |
| Container `pg_dump` / `pg_restore` | **AVAILABLE**: `pg_dump (PostgreSQL) 15.19`, `pg_restore (PostgreSQL) 15.19` |
| Custom-Format Dump (`-Fc`) Support | **YES** (native in `pg_dump` 15.19) |
| Free Disk Space | `D:` **213.57 GB free**; `C:` **32.89 GB free** (DB size is only `12 MB`) |
| Recommended Backup Directory (future phase) | `audit-results/phase-2.6.3B-2-backups/` (outside git-tracked `packages/`/`services/`, ignored or kept local) |

## 2. Exact Commands Prepared for Future Approved Phase (Phase 2.6.3B-2)

*(Zero credentials embedded; uses verified local container `ox-digital-verify-postgres`.)*

### Step 1 — Pre-Backup Identity Verification
```powershell
docker exec -e PGOPTIONS="-c default_transaction_read_only=on" ox-digital-verify-postgres `
  psql -U ox_verify -d ox_digital_disposable_verify -c "SELECT current_database(), current_user, current_schema(), pg_size_pretty(pg_database_size(current_database()));"
```

### Step 2 — Custom-Format Backup (`pg_dump -Fc`)
```powershell
New-Item -ItemType Directory -Force -Path 'D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\audit-results\phase-2.6.3B-2-backups' | Out-Null
$dumpFile = 'D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\audit-results\phase-2.6.3B-2-backups\ox_digital_disposable_verify_pre_263b2.dump'
docker exec ox-digital-verify-postgres pg_dump -U ox_verify -d ox_digital_disposable_verify -Fc --no-owner --no-acl | Set-Content -Path $dumpFile -Encoding Byte
```

### Step 3 — SHA-256 Checksum & `pg_restore --list` Validation
```powershell
Get-FileHash -Algorithm SHA256 $dumpFile
Get-Content -Path $dumpFile -Encoding Byte -Raw | docker exec -i ox-digital-verify-postgres pg_restore --list | Select-Object -First 40
```

### Step 4 — Isolated Restore Verification (Separate Temp DB Inside Same Disposable Container)
```powershell
docker exec ox-digital-verify-postgres createdb -U ox_verify ox_digital_restore_verify_tmp
Get-Content -Path $dumpFile -Encoding Byte -Raw | docker exec -i ox-digital-verify-postgres pg_restore -U ox_verify -d ox_digital_restore_verify_tmp --exit-on-error
docker exec ox-digital-verify-postgres psql -U ox_verify -d ox_digital_restore_verify_tmp -c "SELECT current_database(), (SELECT count(*) FROM information_schema.tables WHERE table_schema='public') AS tables;"
```

### Step 5 — Safe Cleanup of Temporary Restore-Verify DB Only
```powershell
docker exec ox-digital-verify-postgres dropdb -U ox_verify ox_digital_restore_verify_tmp
```
*(Never drops `ox_digital_disposable_verify`, never deletes `ox-digital-verify-postgres_data`, and never touches port 5436.)*
