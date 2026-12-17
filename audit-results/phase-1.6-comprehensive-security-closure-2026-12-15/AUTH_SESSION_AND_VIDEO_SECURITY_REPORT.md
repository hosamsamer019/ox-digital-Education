# Phase 1.6 — Auth, Session Revocation & Video Security Report (SEC-04, SEC-08, SEC-09, SEC-10)

## 1. Cross-Service Session Revocation & Account-State Matrix

| Component | `isSessionRevokedForUser` | `verifyAuthoritativeAccountState` | `mustChangePassword` | Rejects Video Tickets |
|---|---|---|---|---|
| `auth-service` HTTP (`auth.middleware.ts`) | **YES** (`:31`) + `refreshToken` (`auth.controller.ts:257`) | **YES** (`:36`) | Exempt (allows `/me` & `/change-password`) | **YES** (`:21`) |
| `user-service` HTTP (`auth.middleware.ts`) | **YES** (`:51`) | **YES** (`:59`) | **YES** (`403`, `:82`) | **YES** (`:31`) |
| `analytics-service` HTTP (`auth.middleware.ts`) | **YES** (`:48`) | **YES** (`:56`) | **YES** (`403`, `:78`) | **YES** (`:29`) |
| `ai-service` HTTP (`auth.middleware.ts`) | **YES** (`:103`) | **YES** (`:111`) | **YES** (`403`, `:133`) | **YES** (`:87`) |
| `course-service` HTTP (`auth.middleware.ts`) | **YES** (`:61`, `:133`) | **YES** (`:64`, `:141`) | **YES** (`403`, `:73`, `:162`) | **YES** (`:94`) |
| `course-service` Socket.IO (`index.ts`) | **YES** (`:130`) | **YES** (`:135`) | **YES** (`:144`) | **YES** (`:117`) |

## 2. Password-Changing Paths & Revocation Coverage
- `resetPassword` (`auth.controller.ts:375`) → calls `revokeAllUserSessions(user.id)` (tested).
- `changePassword` (`auth.controller.ts:555`) → calls `revokeAllUserSessions(updatedUser.id)` and issues fresh JWT with `iat: revokedAtSec + 1` (behaviorally tested: old access & refresh rejected `401`, fresh token accepted).
- `updateUser` password & `parentPassword` (`user.controller.ts:778-783`) → calls `revokeAllUserSessions(id)` and `revokeAllUserSessions(user.parentId)` (behaviorally tested).
- `acceptInvitation` existing same-institution user (`auth.controller.ts:822-825`) → calls `revokeAllUserSessions(activatedUser.id)`.

## 3. Video Ticket / API Token Separation & Production Secret Requirement
- `course-service/src/middlewares/auth.middleware.ts:24-35` URL-decodes ONLY the pathname (`decodeURIComponent(rawUrl.split('?')[0])`) and matches `/\/lessons\/([a-zA-Z0-9_-]+)\/(stream|hls)(\/|$)/`, blocking `?x=/stream&token=<JWT>`, `%2f` encoding, trailing slashes, and ordinary Bearer JWTs on `/stream` and `/hls`.
- `videoToken.service.ts:19-40` fails closed in `NODE_ENV=production` if `VIDEO_TOKEN_SECRET` is unset OR equals `JWT_SECRET` (behaviorally tested).
- **Operational Deployment Instruction (No `.env` Edited):** Before any production deployment, provision a random >= 32-character `VIDEO_TOKEN_SECRET` (distinct from `JWT_SECRET`) in `services/course-service/.env` via the deployment secret manager.
