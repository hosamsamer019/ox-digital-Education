# Full System Inventory (Phase 1.12)

**Workspace:** `D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB`  
**Git Baseline:** `main` @ `596513b64e7ee6c135cb331f0e43a3af77283865`

## 1. Applications, Services & Shared Packages
- **Frontend (`apps/frontend`):** React + Vite + TailwindCSS + React Router, port `127.0.0.1:5173`, proxying `/api/auth` (`4001`), `/api/ai` (`4003`), `/api/courses|homework|exams|questions|assessments|upload|payments` + `/socket.io` + `/uploads` (`4004`), `/api/analytics` (`4005`), `/api` (`4002`).
- **Backend Microservices:**
  1. `services/auth-service` (`127.0.0.1:4001`): Login, logout, refresh-token rotation, forgot/reset/change password, `/api/auth/me`, primary manager invitation acceptance.
  2. `services/user-service` (`127.0.0.1:4002`): Users, institutions, branches, parents/students, attendance, notifications, Institutional Accounting Core (`/api/accounting/*`), BRD Subscriptions (`/api/manager/*`, `/api/accountant/*`, `/api/teacher/*`).
  3. `services/ai-service` (`127.0.0.1:4003`): Math solver, AI tutor, question generation, AI metrics/analytics (teacher-scoped financial access gated).
  4. `services/course-service` (`127.0.0.1:4004`): Courses, lessons, HLS/video streaming & tickets, homework, exams, assessments, private assessment assets (`/uploads/assessment-assets`), payments & webhooks (`/api/payments/*`), Socket.IO real-time events.
  5. `services/analytics-service` (`127.0.0.1:4005`): Admin, teacher, parent, student, risk, AI, and academic analytics + Stripe webhook (`/api/analytics/stripe/webhook`).
- **Shared Packages:**
  - `packages/database`: Prisma 5.22 schema (64 tables, 32 enums), `validateDatabaseTarget` safety guard (`ox_digital_dev_test` / `ox_digital_disposable_*`), `verifyAuthoritativeAccountState`.
  - `packages/shared` (`@shared/utils`): Redis session revocation store (`initRedisForService`, `blocklistToken`, `claimTokenJtiOnce`, `revokeAllUserSessions`, `isSessionRevokedForUser`), CORS, logger, env validation, tenant context middleware.

## 2. Actual Role Model (`schema.prisma:742-750`)
`ADMIN` (canonical Primary Manager when `isPrimaryManager: true` + valid `institutionId`), `PRIMARY_MANAGER` (portal login selector / legacy role barred from canonical PM login), `ACCOUNTANT`, `TEACHER`, `ONLINE_STUDENT`, `CENTER_STUDENT`, `PARENT`. **No `ASSISTANT` role exists.**
