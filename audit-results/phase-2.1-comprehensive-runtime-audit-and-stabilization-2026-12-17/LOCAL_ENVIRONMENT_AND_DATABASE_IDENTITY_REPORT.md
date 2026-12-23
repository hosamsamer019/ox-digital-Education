# Phase 2.1 — Local Environment and Database Identity Report

**Date:** 2026-12-17  
**Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Binding Policy:** `127.0.0.1` (Loopback Only)

---

## 1. Verified Isolated Docker Containers & Volumes

| Container | Image | Binding | Volume Mount | Status |
| :--- | :--- | :--- | :--- | :---: |
| `ox-digital-verify-postgres` | `postgres:15-alpine` | `127.0.0.1:5435->5432/tcp` | `ox-digital-verify-postgres_data -> /var/lib/postgresql/data` | UP |
| `ox-digital-verify-redis` | `redis:7-alpine` | `127.0.0.1:6385->6379/tcp` | `ox-digital-verify-redis_data -> /data` | UP (`PONG`) |

---

## 2. Read-Only Database Identity Proof

Executed strictly read-only SQL against `ox-digital-verify-postgres`:
- **Database Name (`current_database()`):** `ox_digital_disposable_verify`
- **Database Role (`current_user`):** `ox_verify`
- **Host / Port:** `127.0.0.1:5435`
- **Existing Tables Count:** `64` (vs. `67` models in `packages/database/prisma/schema.prisma`)
- **Existing Local Users (`6` rows, read-only role inventory, zero credentials exposed):** `ADMIN` (`isPrimaryManager=true`), `ACCOUNTANT`, `TEACHER`, `ONLINE_STUDENT`, `CENTER_STUDENT`, `PARENT`.

---

## 3. Verified Local Application Process Ownership (Phase 0 Baseline)

All 6 local application servers were verified via `Win32_Process.CommandLine` to belong exclusively to `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB` and bind strictly to `127.0.0.1`:
- `127.0.0.1:4001` — Auth Service (`tsx src/index.ts`)
- `127.0.0.1:4002` — User Service (`tsx src/index.ts`)
- `127.0.0.1:4003` — AI Service (`tsx src/index.ts`)
- `127.0.0.1:4004` — Course Service (`tsx src/index.ts`)
- `127.0.0.1:4005` — Analytics Service (`tsx src/index.ts`)
- `127.0.0.1:5173` — Frontend Vite (`vite.js --host 127.0.0.1 --port 5173 --strictPort`)

Unrelated containers (such as `ox-digital-nginx` on port `8080`) and sibling workspaces were never touched.
