# Phase 1.10 — Workstream E: Local Runtime, Shutdown Script & Dev Compose Safety (`ENV-01`)

**Classification:** **`INDEPENDENTLY VERIFIED`** *(Local Development Scope)*  
**Local Development Readiness:** **`READY FOR FURTHER LOCAL DEVELOPMENT`**  
**Phase 2A Schema Work Required?** **No**

---

## 1. `stop_server.bat` Hardening
- **Location:** `stop_server.bat:1-75`
- **Controls Verified:**
  - Never invokes `docker-compose.production.yml`, `.env.production`, `docker compose down`, or port-based kills.
  - Uses PowerShell `Get-CimInstance Win32_Process -Filter "Name='cmd.exe'"` validating **both** `$env:SCRIPT_DIR` workspace path AND exact service subpaths `(services\\(auth|user|ai|course|analytics)-service|apps\\frontend)` in `CommandLine` (adversarial fix: no longer matches `start` window titles against `CommandLine`), explicitly skips `Administrator:*` elevated shells, and passes `/FI 'IMAGENAME eq cmd.exe'` to `taskkill /PID ...`.
  - If no verified process matches (e.g., running under an unmanaged terminal), safely reports and refuses to guess.
  - Container stop uses `docker inspect --type container --format "{{.Name}}"` against ONLY `ox-digital-verify-postgres` and `ox-digital-verify-redis` with `errorlevel` reporting, preserving all volumes and unrelated containers (`ox-digital-nginx` on `8080`).
  - **Never executed during Phase 1.10.**

## 2. Local `docker-compose.yml` Hardening (`docker-compose.production.yml` UNTOUCHED)
- **Verified Local-Only Scope:** `docker-compose.yml` (`name: ox-digital-dev`, `ox-digital-dev-*` containers, `ox-digital-dev-network`).
- **Changes Applied:**
  - Added `HOST=0.0.0.0` and `REDIS_URL=redis://redis:6379` in `environment:` for all 5 backend services (`auth`, `user`, `ai`, `course`, `analytics`) so containerized services are reachable via Docker DNS and host loopback mappings.
  - Added `redis` to `depends_on:` for `user-service`, `course-service`, and `analytics-service`.
  - Kept ALL 8 published host ports strictly bound to `127.0.0.1:` (`3000`, `4001–4005`, `5433`, `6380`).
  - Removed stale cosmetic `alsaden-nginx` comment on line 12.
- **Production Isolation Confirmed:** `docker-compose.production.yml` SHA-256 (`6C6D4D0BEDEA394DC753CBC0F41608AF6BBE45F7553B9192E7C8F1B37AABA00F`) is **100% UNCHANGED**. Production Compose updates (`HOST=0.0.0.0`, `REDIS_URL` for `user`/`analytics`, webhook secrets) are documented as blocked for a separately authorized infrastructure phase.
