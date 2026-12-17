# Phase 1.9 — Workstream G: Local Environment Safety Independent Audit

**Classification:** **`PARTIALLY VERIFIED`**  
**Local Development Readiness:** **`READY WITH RESTRICTIONS`**

---

## 1. Independently Verified Local Safety Controls
1. **No Production Compose in `stop_server.bat`:** Verified (`stop_server.bat:1-78`) — zero executable references to `docker-compose.production.yml`, `.env.production`, or `docker compose down`.
2. **Verified Local Container Targeting:** `stop_server.bat:18-19,50-51,62-78` targets ONLY `ox-digital-verify-postgres` and `ox-digital-verify-redis` after exact identity verification via `docker inspect --format "{{.Name}}"` (`L65-66`). Unrelated containers (`ox-digital-nginx` on `8080`) and all volumes are untouched.
3. **Loopback-Only Binding (`127.0.0.1`):**
   - All 5 services default to `HOST || '127.0.0.1'` (`auth:35,40`, `user:56,61`, `ai:522,526`, `course:93,98`, `analytics:43,47`).
   - `start server.bat:162,268` enforces `--host 127.0.0.1` (Vite `5173`) and `HOST=127.0.0.1` (`4001–4005`), aborts on port conflict without killing processes, and refuses to auto-recreate missing containers (`L221-239`).
   - All 8 host port mappings in `docker-compose.yml` (`L13,38,55,71,88,104,121,137`) are bound strictly to `127.0.0.1:`.
   - `docker-compose.production.yml:13` binds only `nginx` to `127.0.0.1:${HTTP_PORT:-8080}:80` and was untouched.
4. **No Automatic `.env.production` Loading in Local Dev:** `services/ai-service/src/config/envLoader.ts:19-32` loads `.env.production` ONLY when `NODE_ENV === 'production'`. All other 4 services call plain `dotenv.config()`.

## 2. Remaining Operational Restrictions & Findings (From Adversarial Review)
| Severity | Location | Finding |
|---|---|---|
| **CRITICAL (Docker/Prod Only)** | `services/*/src/index.ts`, `services/Dockerfile:33-88`, `docker-compose.yml:29-110`, `docker-compose.production.yml:53-228` | Because all 5 services default to `HOST=127.0.0.1` and neither `Dockerfile` nor Compose sets `HOST=0.0.0.0`, services running **inside Docker containers** will be unreachable from Nginx or host port mappings. *(Does NOT affect native local dev via `start server.bat`.)* |
| **CRITICAL (Prod Compose Only)** | `docker-compose.production.yml:93-119, 207-228` | `user-service` and `analytics-service` omit `REDIS_URL` and `depends_on: redis`, causing startup `exit 1` in production Compose. Also `course-service`/`analytics-service` omit payment webhook secrets in prod Compose (`L177-194, 215-225`). |
| **HIGH (Local Script UX/Safety)** | `stop_server.bat:27-40` | `taskkill /FI "WINDOWTITLE eq %%~T" /T /F` (`L38`) omits `/FI "IMAGENAME eq cmd.exe"` (could close an unrelated app whose window title starts with `OX-DIGITAL ...` if a matching `cmd.exe` exists), and misses elevated shells (`Administrator: ...`) or Windows 11 Windows Terminal tabs (`WINDOWTITLE` = `N/A`). |
| **LOW (Cosmetic)** | `docker-compose.yml:12` | Stale comment mentions `alsaden-nginx` (no executable reference). |
