# Stage F — Financial Regression & Security Test Results

All suites executed sequentially with zero failures:

| Suite | Type | Passed / Total | Exit Code |
|---|---|---|---|
| `phase2_6_3b2_real_pg_concurrency.mjs` (against `127.0.0.1:5435`) | **Real PostgreSQL 15.19 Multi-Connection Concurrency** | **11 / 11** | `0` |
| `services/user-service/test/phase2_6_3a_ledger_and_concurrency.test.ts` | Unit + Mocked Concurrency | **6 / 6** | `0` |
| `services/user-service/test/phase2_6_1_financial_governance.test.ts` | Unit (Governance / SoD / Activation) | **4 / 4** | `0` |
| `services/course-service/phase2_6_1_financial_security.test.ts` | Unit (Access Precedence / Pricing / Refunds / Socket) | **5 / 5** | `0` |
| `services/course-service/phase2_4_3_video_url_exposure.test.ts` | Unit (Video URL Exposure Regression) | **6 / 6** | `0` |

**Grand Total Executed in Phase 2.6.3B-2:** **32 / 32 PASSED (0 failures, 0 skipped)**

## Explicit Security Layer Distinctions
- **RLS Activation Verification:** Verified `28` tables have `relrowsecurity = true` (`0` forced) on `ox_digital_disposable_verify`.
- **PostgreSQL Restricted-Role Behavior:** **NOT TESTED** (`ox_verify` is `SUPERUSER`/`BYPASSRLS`).
- **Application-Layer Tenant Isolation:** Verified across backend authorization/governance unit tests.
- **Production / Staging Security Status:** **UNVERIFIED** (strictly out of scope).
