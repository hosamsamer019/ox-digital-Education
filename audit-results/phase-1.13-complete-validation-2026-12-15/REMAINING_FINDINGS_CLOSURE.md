# Phase 1.13 — Remaining Findings Closure Log

| Finding | Severity | Status | Exact Files Modified | Evidence |
|---|---|---|---|---|
| **M1** (`PARENT`/`ACCOUNTANT` listing assessments) | Medium | **CLOSED** | `services/course-service/src/controllers/assessment.controller.ts` | Live API (`403` for `PARENT` & `ACCOUNTANT`) + Vitest `phase1_12_payment_and_enrollment_fixes.test.ts` + Independent Review |
| **M2** (`stripe.webhook.ts` CREATE path currency/tenant/price/status & `payment_failed` provider check) | Medium | **CLOSED** | `services/analytics-service/src/controllers/stripe.webhook.ts` | Live API (`M2` underpaid CREATE rejected) + Vitest `analytics-service` (17/17) + Independent Review |
| **M3** (`createPayment` empty role, academic level, 400 unknown provider, `lookupIds` on `FAILED`) | Medium | **CLOSED** | `services/course-service/src/controllers/payment.controller.ts` | Live API (`M3`) + Vitest `course-service` (32/32) + Independent Review |
| **M4** (Same-second logout-then-relogin race & multi-device blast) | Medium | **CLOSED** | `services/auth-service/src/controllers/auth.controller.ts` + all 6 auth middlewares (`auth`, `user`, `course`, `analytics`, `ai`, `socketAuth.ts`) | Live Redis test (`M4` old JTI `401` across 4 services while same-second re-login `200`) + Vitest `auth-service` (9/9) + Independent Review |
| **Low Fixes** (`enrollCourse` student role & `P2002->409`, `stripe.provider.ts` currency safety, `paymob.provider.ts` fail-closed config, `fawry.provider.ts` `merchantRefNumber`) | Low | **CLOSED** | `course.controller.ts`, `stripe.provider.ts`, `paymob.provider.ts`, `fawry.provider.ts` | Live API + Vitest + Independent Review |
