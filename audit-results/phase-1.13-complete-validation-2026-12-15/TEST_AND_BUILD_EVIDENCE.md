# Test & Build Evidence (Phase 1.13)

## 1. Static TypeScript Verification (`tsc --noEmit`) — 5 / 5 PASSED (`EXIT=0`)
- `services/auth-service`: `EXIT=0`
- `services/user-service`: `EXIT=0`
- `services/course-service`: `EXIT=0`
- `services/analytics-service`: `EXIT=0`
- `services/ai-service`: `EXIT=0`

## 2. Real Local Infrastructure Tests (NOT Mocked — Real Postgres 5436 + Real Redis 6386 + Live HTTP/Vite)
- **Full Multi-Role User Journeys (`run_p113_full_journeys.mjs`):** **10 / 10 PASSED, 0 FAILED (`EXIT=0`)**
- **Isolated Headless Browser E2E (`run_p113_browser_e2e.mjs`, Puppeteer + Edge):** **12 / 12 PASSED, 0 FAILED (`EXIT=0`)**

## 3. Mock-Based Behavioral Vitest Regression Matrix (`DISABLE_REDIS=true`, `NODE_ENV=test`)
| Package | Suites | Passed | Failed | Exit Code | Infrastructure |
|---|---|---|---|---|---|
| `services/analytics-service` | 4 | **17** | 0 | `0` | Mocked DB / Stripe SDK |
| `services/auth-service` | 2 | **9** | 0 | `0` | Mocked DB / Redis seam |
| `services/user-service` | 3 | **16** | 0 | `0` | Mocked DB / Redis seam |
| `services/ai-service` | 3 | **10** | 0 | `0` | Mocked DB / AI provider |
| `services/course-service` | 6 | **32** | 0 | `0` | Mocked DB / Crypto |
| `apps/frontend` | 1 | **4** | 0 | `0` | jsdom |
| **TOTAL** | **19** | **88** | **0** | **`0`** | Mocked unit/behavioral |
