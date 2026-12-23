# Database Identity Before and After (Option 1 Execution)

| Field | Before Option 1 | After Option 1 | Status |
|---|---|---|---|
| Container | `ox-digital-verify-postgres` (`postgres:15-alpine`) | `ox-digital-verify-postgres` (`postgres:15-alpine`) | Unchanged |
| Port Binding | `127.0.0.1:5435->5432/tcp` | `127.0.0.1:5435->5432/tcp` | Unchanged |
| Volume | `ox-digital-verify-postgres_data` | `ox-digital-verify-postgres_data` | Unchanged |
| `current_database()` | `ox_digital_disposable_verify` | `ox_digital_disposable_verify` | Exact Match |
| `current_user` | `ox_verify` | `ox_verify` | Exact Match |
| `current_schema()` | `public` | `public` | Exact Match |
| PostgreSQL Version | `PostgreSQL 15.19` | `PostgreSQL 15.19` | Exact Match |
| Port `5436` / Production / Staging | Not contacted | Not contacted | Clean |
