# OX-DIGITAL Education — Phase 1.7 Local Development Environment Safety Assessment

**Date:** 2026-12-15 (Asia/Cairo, UTC+2)  
**Authorized Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Scope:** Strictly Read-Only Audit of Startup Scripts, Listener Bindings, Ports, Vite Proxy, Docker Compose Files & Production Isolation (Objective F)

---

## 1. Local Environment Safety Verdict

**VERDICT:** **`SAFE FOR ISOLATED LOCAL DEVELOPMENT WITH SPECIFIC SCRIPT & DOCKER WARNINGS`**

- **Active Local Stack (`start server.bat` + Vite + 5 Services + Isolated Postgres/Redis):** **SAFE.** All listeners default strictly to `127.0.0.1`, all Vite proxies target `127.0.0.1:4001-4005`, zero routing to unrelated `ox-digital-nginx` on port `8080`, and `start server.bat` targets only `ox-digital-verify-postgres` (`5435`) and `ox-digital-verify-redis` (`6385`) without resetting databases or killing unrelated processes.
- **DO NOT RUN `stop_server.bat`:** Contains a **HIGH** safety hazard that targets the **production** Docker Compose stack (`ox-digital-education`).

---

## 2. Listener Bindings & Port Verification (Source Code Audit)

| Component | File & Line Reference | Default Host | Default Port | Skips Listen in `NODE_ENV=test`? | Status |
|---|---|---|---|---|---|
| **Auth Service** | `services/auth-service/src/index.ts:15,43-44` | `127.0.0.1` | `4001` | Yes | **PASS** |
| **User Service** | `services/user-service/src/index.ts:22,56-57` | `127.0.0.1` | `4002` | Yes | **PASS** |
| **AI Service** | `services/ai-service/src/index.ts:68,539-540` | `127.0.0.1` | `4003` | Yes | **PASS** |
| **Course Service** | `services/course-service/src/index.ts:28,221-222` | `127.0.0.1` | `4004` | Yes | **PASS** |
| **Analytics Service** | `services/analytics-service/src/index.ts:14,43-44` | `127.0.0.1` | `4005` | Yes | **PASS** |
| **Frontend (Vite)** | `apps/frontend/vite.config.ts:41-116` | `127.0.0.1` | `5173` | N/A | **PASS** |
| **Isolated Postgres** | `start server.bat:90-94,221-239` | `127.0.0.1` | `5435` | N/A | **PASS** |
| **Isolated Redis** | `start server.bat:90-94,221-239` | `127.0.0.1` | `6385` | N/A | **PASS** |

- **Vite Proxy Isolation (`apps/frontend/vite.config.ts:41-116`):** All 13 proxy rules route strictly to `http://127.0.0.1:4001-4005` (`/api/auth`->4001, `/api/ai`->4003, `/api/{courses,homework,exams,questions,assessments,upload,payments}`+`/socket.io`+`/uploads`->4004, `/api/analytics`->4005, `/api`->4002). **Zero references to port `8080` (`ox-digital-nginx`) or external production URLs.**
- **`start server.bat` (`:1-299`) & `start_server.bat` (`:1-4`):**
  - Verifies 6 `.env` files before starting (`:33-81`).
  - Checks `ox-digital-verify-postgres` (`127.0.0.1:5435`) and `ox-digital-verify-redis` (`127.0.0.1:6385`); refuses to auto-recreate missing containers (`:90-94,221-239`); performs **zero** DB migrations, seeds, or resets.
  - Aborts safely on port conflicts (`:241-250`) without `taskkill`; skips already-healthy services (`:154-156,258-262`); enforces `HOST=127.0.0.1` (`:268`) and `--host 127.0.0.1 --port 5173 --strictPort` (`:162`).

---

## 3. Confirmed Local Environment Safety Hazards

| Severity | File & Lines | Hazard Description | Risk / Impact |
|---|---|---|---|
| **HIGH** | `stop_server.bat:13-20` | Runs `docker compose -p ox-digital-education --env-file .env.production -f docker-compose.production.yml stop` instead of stopping local dev windows launched by `start server.bat` / `start_server.bat`. | Running `stop_server.bat` will **stop the production `ox-digital-education` Docker stack** if present on the same machine, and will NOT stop local dev processes. |
| **MEDIUM** | `stop.bat:10-28` | Kills `WINDOWTITLE eq MathPlatform_*` (legacy `start.bat` only), NOT `start server.bat`'s `OX-DIGITAL *` windows. | No dedicated safe stop script exists for `start server.bat`. |
| **MEDIUM** | `services/ai-service/src/index.ts:19-39` | `candidateEnvPaths` includes `../../.env.production` (`L25`) and `../../.env` (`L26`). | Any env var missing from `services/ai-service/.env` is silently backfilled from repo-root `.env.production` if present. |
| **MEDIUM** | `docker-compose.yml:13,38,55,71,88,104,121,137` | Publishes ports `4001-4005`, `3000`, `5433` (default password `password`), and `6380` on **`0.0.0.0`** (missing `127.0.0.1:` prefix). | LAN/network exposure if `docker compose up` is run directly. |
| **MEDIUM** | `docker-compose.isolated-dev.override.yml:22,32,41,52,59,68,85-86` | Attaches isolated dev containers to external `ox-digital-network` (the production network from `docker-compose.production.yml:318-320`). | Cross-environment Docker network overlap if used. |
| **LOW/MED** | `start.bat:14-54` & `start_cloudflare_tunnel.bat:22-42` | Legacy `start.bat` omits `HOST=127.0.0.1` and container checks; `start_cloudflare_tunnel.bat` targets `docker-compose.production.yml` and runs PowerShell with `-ExecutionPolicy Bypass`. | Risk of accidental public tunneling or misconfigured startup if invoked instead of `start server.bat`. |
| **LOW/MED** | `docker-compose.staging.yml:11-12,309` | Publishes staging Nginx on `0.0.0.0:8090`/`8444` and Postgres on `127.0.0.1:5432` (contradicting comment at `:315`, risking host Postgres conflict). | Staging misconfiguration risk when staging is eventually prepared. |

---

## 4. Isolation Confirmation
- No commands were executed against `start server.bat`, `stop_server.bat`, Docker, or any running service during Phase 1.7.
- Unrelated sibling container `ox-digital-nginx` (port `8080`) and sibling workspace `D:\OX-DIGITAL\Mathe\Mathteachersmartplatform-main` were strictly untouched.
