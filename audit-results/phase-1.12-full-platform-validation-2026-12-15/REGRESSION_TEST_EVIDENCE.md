# Regression Test Evidence (Phase 1.12)

## 1. TypeScript Static Checks (`tsc --noEmit`)
- `services/course-service`: **`EXIT=0`**
- `services/analytics-service`: **`EXIT=0`**

## 2. Real Local Infrastructure Live E2E Suite (PostgreSQL 15 + Redis 7 + 5 Live Services)
- **Command:** `node scratch/run_p112_live_e2e.mjs` against `127.0.0.1:4001, 4002, 4004, 4005, 5173`, Postgres `127.0.0.1:5436/ox_digital_disposable_p112`, Redis `127.0.0.1:6386`.
- **Result:** **27 / 27 PASSED, 0 FAILED, 0 SKIPPED (`EXIT=0`)**. (Real DB & Redis — NOT mocked.)

## 3. Mock-Based Behavioral Vitest Regression Matrix (`DISABLE_REDIS=true`, `NODE_ENV=test`)
Executed directly via `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\node_modules\.bin\vitest.cmd`:

| Package | Suites | Passed | Failed | Skipped | Exit Code | Infrastructure |
|---|---|---|---|---|---|---|
| `services/analytics-service` | 4 | **17** | 0 | 0 | `0` | Mocked DB / Stripe SDK |
| `services/auth-service` | 2 | **9** | 0 | 0 | `0` | Mocked DB / Redis seam |
| `services/user-service` | 3 | **16** | 0 | 0 | `0` | Mocked DB / Redis seam |
| `services/ai-service` | 3 | **10** | 0 | 0 | `0` | Mocked DB / AI provider |
| `services/course-service` (incl. new `phase1_12_payment_and_enrollment_fixes.test.ts`) | 6 | **31** | 0 | 0 | `0` | Mocked DB / Stripe & Paymob crypto |
| `apps/frontend` (`Phase1FinancialUiRemediation.test.tsx`) | 1 | **4** | 0 | 0 | `0` | jsdom / mocked API |
| **TOTAL (Core Regression Matrix)** | **19** | **87** | **0** | **0** | **`0`** | Mocked unit/behavioral |

- *Additional frontend jsdom suites run:* `FirstLoginPasswordChange.test.tsx` (**6/6 PASS**), `AuthContext.test.tsx` (**2/2 PASS**).
- *Excluded / non-Vitest files:* `ai-service/test/chat-deletion.test.ts` & `openrouter.mock.test.ts` (standalone scripts, no Vitest suite); `course-service/phase1_6_security_closure.test.ts` (writes temp PNG file); `sec003*.test.ts` (connects to real DB).
