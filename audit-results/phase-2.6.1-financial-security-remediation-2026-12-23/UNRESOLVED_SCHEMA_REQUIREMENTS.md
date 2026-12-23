# Phase 2.6.1 — Unresolved Schema Requirements (`BLOCKED BY SCHEMA APPROVAL`)

Per Section 7 & Section 11, **zero Prisma schema edits or migrations** were executed in Phase 2.6.1. The following 4 schema enhancements are proposed for a separately authorized migration phase:

| # | Prisma Object (`packages/database/prisma/schema.prisma`) | Current State | Proposed Schema Change | Security / Governance Impact |
|---|---|---|---|---|
| **1** | `enum FinancialAccessStatus` (`:1621`) & `User`/`StudentTeacher` defaults (`:194, :1717`) | `ACTIVE \| GRACE_PERIOD \| LOCKED \| RESTRICTED` with `@default(ACTIVE)` | Add `PENDING_ACTIVATION` enum value and evaluate changing default for institutional accounts | Distinguishes newly created unactivated students from overdue-locked students at the DB level (`POLICY 04`). Currently mitigated in app code via `LOCKED`. |
| **2** | `enum CollectionStatus` (`:1440`) | `COLLECTED \| DEPOSITED \| REVERSED` | Add `PENDING_APPROVAL` enum value (default on accountant entry, transition to `COLLECTED` on Primary Manager approval) | Allows deferring `Cashbox` balance credit until Primary Manager approval at the schema level (`POLICY 02`, `POLICY 03`). Currently mitigated in app code by deferring `StudentObligation` allocation and access recalculation until `approveCollection`. |
| **3** | `model Payment` (`:447, :454`) | `providerOrderId String?` with `@@index([providerOrderId])` | Add `@unique` constraint on `providerOrderId` (or composite `@@unique([provider, providerOrderId])`) | Enforces DB-level duplicate-webhook/order prevention independent of advisory locks (`C-4`, `H-2`). |
| **4** | `model SubscriptionPayment` (`:1829`) | `status String @default("CONFIRMED")` | Replace untyped `String` with enum `PENDING_APPROVAL \| CONFIRMED \| CANCELLED` | Enforces valid BRD payment state transitions at the DB level (`POLICY 03`, `POLICY 05`). |
