# Test Evidence, Assertions, Limitations & Excluded Suites (Phase 1.11)

**Execution Mode:** Strictly read-only — zero source or test modifications, zero database connections, zero file writes, zero network calls (`DISABLE_REDIS=true`, `NODE_ENV=test`).

---

## 1. Evidence Classification Matrix

| Verification Category | Executed in Phase 1.11? | Result | Key Takeaway |
|---|---|---|---|
| **1. Static Source & Schema Inspection** | **YES** | **COMPLETED** | Uncovered fatal `PAY-01` (`include: { course: true }` vs missing Prisma relation), `PAY-02` (free paid-course enroll), `PAY-03` (Stripe event mismatch), `PAY-05` (`GET /api/assessments` leak), `PAY-06` (fail-open currency). |
| **2. Mock-Based Behavioral Tests (Vitest)** | **YES** | **30 / 30 PASSED (`EXIT=0`)** | Proves mocked controller logic only — **blind to Prisma schema errors (`PAY-01`), real PostgreSQL locks, and live provider payloads**. |
| **3. Real Local Integration Tests (PostgreSQL + Prisma)** | **NO (EXCLUDED BY SAFETY BOUNDARY)** | **BLOCKED** | Prohibited in Phase 1.11 (no DB access/writes). Note: If run against real Prisma, `course-service` webhook tests would immediately **FAIL with HTTP 500 `PrismaClientValidationError`**. |
| **4. External Provider Verification (Stripe/Paymob/Fawry)** | **NO (PROHIBITED)** | **NOT VERIFIED** | Zero network calls; official Paymob & Fawry merchant specs are not present in the repository. |

---

## 2. Executed Side-Effect-Free Vitest Commands & Exact Counts

### Command 1 — `services/analytics-service`
```powershell
$env:DISABLE_REDIS="true"; $env:NODE_ENV="test"
Set-Location "D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\services\analytics-service"
npx vitest run test/phase1_6_stripe_concurrency.test.ts test/phase1_10_stripe_enrollment_recovery.test.ts
```
- **Exit Code:** `0`
- **Result:** **2 / 2 test files passed — 6 / 6 tests passed** (`8.74s`):
  - `test/phase1_6_stripe_concurrency.test.ts`: **4 / 4 passed** (valid/invalid Stripe signature, unpaid/missing order rejection, `Promise.all` single-process concurrency serialization, `payment_intent.payment_failed` does not downgrade `COMPLETED`).
  - `test/phase1_10_stripe_enrollment_recovery.test.ts`: **2 / 2 passed** (atomic `courseEnrollment.upsert` on pre-existing `PENDING` `checkout.session.completed`, retry recovery on `COMPLETED`, cross-institution `payment_failed` rejection, plus static `stop_server.bat` / `docker-compose.yml` assertions).
- **Mocking Limitations:** Mocks `packages/database/src/index.js` with an in-memory `paymentsStore` array and `vi.fn()` `$executeRaw`; never exercises real PostgreSQL `pg_advisory_xact_lock`, real Prisma validation, `payment_intent.succeeded`, missing `session.currency`, or `courseId: null` on newly created payments.

### Command 2 — `services/course-service`
```powershell
$env:DISABLE_REDIS="true"; $env:NODE_ENV="test"
Set-Location "D:\OX-DIGITAL\Mathe\OX-DIGITAL-GITHUB\services\course-service"
npx vitest run sec02_sec03_sec04_sec05_sec07_course_security.test.ts phase1_8_security_remediation.test.ts phase1_10_security_closure.test.ts phase1_teacher_scoped_access.test.ts
```
- **Exit Code:** `0`
- **Result:** **4 / 4 test files passed — 24 / 24 tests passed** (`14.47s`):
  - `sec02_sec03_sec04_sec05_sec07_course_security.test.ts`: **10 / 10 passed**
  - `phase1_8_security_remediation.test.ts`: **6 / 6 passed**
  - `phase1_10_security_closure.test.ts`: **3 / 3 passed**
  - `phase1_teacher_scoped_access.test.ts`: **5 / 5 passed**
- **Critical Mock Blind Spot Confirmed:** `phase1_10_security_closure.test.ts:233-237` mocks `mockDb.payment.findFirst` to return `{ ..., course: { institutionId: 'inst-a' } }`, completely masking the fatal real-Prisma `PrismaClientValidationError` (`PAY-01`) caused by `include: { course: true }` on `model Payment` which has no `course` relation!

---

## 3. Excluded Test Files (Safety Boundary Compliance)

| Excluded File | Reason for Exclusion |
|---|---|
| `services/course-service/sec003.test.ts` | Imports real `db` (`packages/database/src/index.js`) with no mock; attempts live DB queries. |
| `services/course-service/sec003_runtime.test.ts` | Connects to real PostgreSQL and executes `prisma.payment.create`, `update`, `deleteMany`, `courseEnrollment.upsert`, `deleteMany`. |
| `services/course-service/sec001_sec002_runtime.test.ts` | Connects to real PostgreSQL and creates/deletes `CourseEnrollment` and test users. |
| `services/course-service/phase1_6_security_closure.test.ts` | Creates and unlinks a temporary PNG file on disk (`fs.writeFileSync` / `unlinkSync`). |
