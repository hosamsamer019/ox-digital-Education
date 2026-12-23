# Proposed Prisma Schema Changes (S-02 & S-03 — NOT APPLIED)

**Current `packages/database/prisma/schema.prisma` SHA-256:** `2F1606704AB09E2DB0E72F1833DCF05E875E39454BE941C7771A8F3972A0DAFA` (**UNMODIFIED**)

## 1. Proposal S-02 — `CollectionStatus.PENDING_APPROVAL`

### Existing Schema (`schema.prisma:1440-1444`)
```prisma
enum CollectionStatus {
  COLLECTED
  DEPOSITED
  REVERSED
}
```

### Proposed Schema (For Phase 2.6.3B-2 After Approval)
```prisma
enum CollectionStatus {
  PENDING_APPROVAL
  COLLECTED
  DEPOSITED
  REVERSED
}
```

## 2. Proposal S-03 — Composite Provider-Order Uniqueness on `Payment`

### Existing Schema (`schema.prisma:434-458`)
```prisma
model Payment {
  id              String        @id @default(uuid())
  userId          String
  institutionId   String?
  branchId        String?
  amount          Float
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt
  date            DateTime      @default(now())
  courseId        String?
  currency        String        @default("EGP")
  metadata        Json?
  provider        String?
  providerOrderId String?
  status          PaymentStatus @default(PENDING)
  ...
  @@index([userId])
  @@index([providerOrderId])
  @@index([createdAt])
  @@index([institutionId])
  @@index([branchId])
}
```

### Proposed Schema (For Phase 2.6.3B-2 After Approval)
```prisma
model Payment {
  ...
  @@unique([provider, providerOrderId])
  @@index([userId])
  @@index([providerOrderId])
  @@index([createdAt])
  @@index([institutionId])
  @@index([branchId])
}
```

## 3. Explicitly Excluded Proposals
- `S-01` (`FinancialAccessStatus.PENDING_ACTIVATION`): Not proposed; existing `LOCKED` provides required fail-closed behavior per Phase 2.6.2.
- `S-04` (`SubscriptionPayment.status` String-to-Enum): Not proposed in this phase.
