# API & Service Integration Evidence (Phase 1.12)

## 1. Isolated Live Stack Topology (`127.0.0.1` Only)
- `auth-service`: `http://127.0.0.1:4001/health` → `200 OK` (connected to `ox_digital_disposable_p112` on `5436` + Redis on `6386`)
- `user-service`: `http://127.0.0.1:4002/health` → `200 OK`
- `course-service`: `http://127.0.0.1:4004/health` → `200 OK`
- `analytics-service`: `http://127.0.0.1:4005/health` → `200 OK`
- `frontend` (Vite): `http://127.0.0.1:5173/` → `200 OK`

## 2. Live Integration Suite Results (`run_p112_live_e2e.mjs`)
- **Total:** **27 / 27 PASSED, 0 FAILED (`EXIT=0`)** against real PostgreSQL 15 + real Redis 7 + real Express/Prisma services:
  - 8/8 valid multi-role logins (`PRIMARY_MANAGER`, `ACCOUNTANT`, `TEACHER`, `ONLINE_STUDENT`, `CENTER_STUDENT`, `PARENT`, Inst B Manager & Student).
  - 4/4 auth boundary rejections (`nonPmAdmin`, `legacyPm`, `disabledStudent`, wrong password).
  - 2/2 live Redis revocation checks (refresh-token atomic rotation replay blocked `401`; logout revokes active Bearer JWT across `4001`, `4002`, `4004`, `4005`).
  - 7/7 real-Prisma payment, enrollment & assessment checks (`PAY-01`, `PAY-02`, `PAY-03`, `PAY-05`, delayed failure, Paymob `is_auth` + forged HMAC).
  - 6/6 cross-tenant & RBAC checks (Inst B course enroll `403`, student admin analytics `403`, accountant payment create `403`, Inst B manager revenue isolation `0` + no password hashes, parent analytics no password hashes).
