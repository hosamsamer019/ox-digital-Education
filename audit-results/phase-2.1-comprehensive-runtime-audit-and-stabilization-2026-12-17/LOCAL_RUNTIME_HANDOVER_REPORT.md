# Phase 2.1 — Local Runtime Handover Report

**Date:** 2026-12-17  
**Local Project Status:** **`RUNNING AND VERIFIED`** (Left running on `127.0.0.1` for owner inspection)

---

## 1. Selective Service Restart Performed

Only the two modified backend OX-DIGITAL services were restarted after verifying exact `Win32_Process.CommandLine` ownership (`D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`):
- `user-service` (`127.0.0.1:4002`): old PID `14272` stopped → restarted cleanly as PID `13964` (`HTTP 200 OK`)
- `analytics-service` (`127.0.0.1:4005`): old PID `10452` stopped → restarted cleanly as PID `1868` (`HTTP 200 OK`)
- Unmodified services (`4001`, `4003`, `4004`, `5173`), Docker containers (`ox-digital-verify-postgres`, `ox-digital-verify-redis`), and unrelated containers (`ox-digital-nginx` on `8080`) were left untouched.

---

## 2. Live Running Endpoints (`127.0.0.1` Only)

| Component | Endpoint | Status | Bind Address | PID |
| :--- | :--- | :---: | :--- | :---: |
| **Frontend (Vite)** | `http://127.0.0.1:5173` | **200 OK** | `127.0.0.1` | `16416` |
| **Auth Service** | `http://127.0.0.1:4001/health` | **200 OK** | `127.0.0.1` | `6756` |
| **User Service** | `http://127.0.0.1:4002/health` | **200 OK** | `127.0.0.1` | `13964` |
| **AI Service** | `http://127.0.0.1:4003/health` | **200 OK** | `127.0.0.1` | `10656` |
| **Course Service** | `http://127.0.0.1:4004/health` | **200 OK** | `127.0.0.1` | `8720` |
| **Analytics Service** | `http://127.0.0.1:4005/health` | **200 OK** | `127.0.0.1` | `1868` |
| **PostgreSQL** | `127.0.0.1:5435` (`ox-digital-verify-postgres`) | **UP** | `127.0.0.1` | Docker |
| **Redis** | `127.0.0.1:6385` (`ox-digital-verify-redis`) | **UP (`PONG`)** | `127.0.0.1` | Docker |
