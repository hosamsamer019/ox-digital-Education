# Phase 2.0.1 — NF-11 Original Requirement & Independent Verification

- **Original Requirement (Phase 1.20 `UNIMPLEMENTED_AND_PARTIAL_REQUIREMENTS.md`):**
  `NF-11` — *"No matching local stop script for `start server.bat` (`stop.bat` and `stop_server.bat` target legacy/production, not `start server.bat`)."*
- **Independent Source Verification (`start server.bat` vs `stop_server.bat`, neither executed):**
  1. `start server.bat:162,268` launches local `cmd.exe` windows for `services\{auth,user,ai,course,analytics}-service` and `apps\frontend` inside `%SCRIPT_DIR%`, plus containers `ox-digital-verify-postgres` and `ox-digital-verify-redis`.
  2. `stop_server.bat:31` inspects `Win32_Process` (`Name='cmd.exe'`) requiring BOTH `$env:SCRIPT_DIR` AND `(services\\(auth|user|ai|course|analytics)-service|apps\\frontend)` before stopping a PID, and explicitly skips elevated `Administrator:*` windows.
  3. `stop_server.bat:41-42,53-72` verifies exact container identity via `docker inspect --type container --format "{{.Name}}"` and stops ONLY `ox-digital-verify-postgres` and `ox-digital-verify-redis` without touching `docker-compose.production.yml`, unrelated containers (e.g. `ox-digital-nginx`), or volumes, and handles already-stopped/missing containers safely.
  4. Confirmed by existing regression test `services/user-service/test/phase1_8_parent_redis_and_scripts.test.ts`.
- **Independent Verdict:** **VERIFIED CLOSED** (already satisfied by Phase 1.8/1.10 hardening of `stop_server.bat`).
