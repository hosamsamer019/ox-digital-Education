# Database Identity & Availability Verification

**Authorization Scope:** Strictly `127.0.0.1:5435`, database `ox_digital_disposable_verify`, schema `public`, role `ox_verify`, container `ox-digital-verify-postgres`.  
**Port 5436 / Production / Staging:** **NOT CONTACTED**.

## 1. Host TCP & Docker Inspection (Read-Only)

| Check | Result |
|---|---|
| Host TCP `127.0.0.1:5435` | **OPEN** |
| Container `ox-digital-verify-postgres` | **RUNNING** (`Up 2 hours`, image `postgres:15-alpine`) |
| Port Binding | `127.0.0.1:5435->5432/tcp` (loopback-only) |
| Docker Volume | `ox-digital-verify-postgres_data` (`local`) |
| Container Lifecycle Mutations | **NONE** (not started, stopped, or restarted) |

## 2. PostgreSQL Session Identity Gate (Strictly Read-Only)

Executed via:
`docker exec -i -e PGOPTIONS="-c default_transaction_read_only=on" ox-digital-verify-postgres psql -U ox_verify -d ox_digital_disposable_verify -v ON_ERROR_STOP=1` inside `BEGIN TRANSACTION READ ONLY;`.

| Identity Field | Expected | Observed | Match |
|---|---|---|---|
| `current_database()` | `ox_digital_disposable_verify` | `ox_digital_disposable_verify` | **MATCH** |
| `current_user` | `ox_verify` | `ox_verify` | **MATCH** |
| `current_schema()` | `public` | `public` | **MATCH** |
| `transaction_read_only` | `on` | `on` | **MATCH** |
| `default_transaction_read_only` | `on` | `on` | **MATCH** |
| `inet_server_addr()` / `inet_server_port()` | Local socket / `127.0.0.1:5435->5432` | `NULL` (Unix domain socket inside verified container bound to `127.0.0.1:5435->5432/tcp`) | **MATCH** |
| PostgreSQL Version | PostgreSQL 15.x | `PostgreSQL 15.19 on x86_64-pc-linux-musl` | **MATCH** |

**Identity Gate Verdict:** **PASSED** (zero credentials printed; read-only enforced at both PostgreSQL session and transaction levels).
