# Phase 2.6.2 — Course Pricing & Password Security Verification

## 1. Course Pricing Authority (`POLICY 08`) — **`VERIFIED CLOSED`**
- `services/course-service/src/controllers/course.controller.ts:1254-1259` (`createCourse`): Rejects any request containing `price` when `!isPrimaryManager` (`403 COURSE_PRICING_PRIMARY_MANAGER_ONLY`).
- `services/course-service/src/controllers/course.controller.ts:1370-1376, 1414` (`updateCourse`): Rejects any request containing `price` (including `price: 0` or unchanged price) when `!isPrimaryManager` (`403 COURSE_PRICING_PRIMARY_MANAGER_ONLY`), and guards the Prisma update object with `isPrimaryManager`.
- Workspace-wide search confirmed **zero** alternate or bulk API routes capable of mutating `Course.price`.

## 2. Default Password Security (`H-3`) — **`VERIFIED CLOSED`**
- Exhaustive search of `services/user-service/src/` confirmed **zero** remaining hardcoded default passwords (`Student@123456`, `Parent@123456`, `Password@123`, etc.).
- All auto-generated passwords use `crypto.randomBytes(...)` (`brdSubscription.service.ts:69, 91, 257, 531`; `user.controller.ts:513, 707`) and set `mustChangePassword: true` without logging generated secrets.
- Mandatory password change (`mustChangePassword: true`) is actively enforced across **all** services:
  - `course-service/src/middlewares/auth.middleware.ts:94-99, 208-213` (`403 PASSWORD_CHANGE_REQUIRED`)
  - `user-service/src/middlewares/auth.middleware.ts:85-90` (`403`)
  - `ai-service/src/middlewares/auth.middleware.ts:104-109` (`403`)
  - `analytics-service/src/middlewares/auth.middleware.ts:83-88` (`403`)
  - `course-service/src/socketAuth.ts:55-57` (handshake rejected)
  - `auth-service/src/controllers/auth.controller.ts:603-612` (`changePassword` clears `mustChangePassword: false` and revokes all prior sessions).
