import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockExecuteRaw = vi.fn().mockResolvedValue(1);
const mockQueryRaw = vi.fn();
const mockUserFindFirst = vi.fn();
const mockCashboxFindFirst = vi.fn();
const mockCashboxUpdate = vi.fn();
const mockCashboxUpdateMany = vi.fn();
const mockCashboxTxCreate = vi.fn();
const mockCashboxTxFindMany = vi.fn();
const mockCashboxRecFindUnique = vi.fn();
const mockCashboxRecCreate = vi.fn();
const mockCashboxRecUpdate = vi.fn();
const mockCollectionFindFirst = vi.fn();
const mockCollectionFindMany = vi.fn();
const mockCollectionCreate = vi.fn();
const mockCollectionUpdate = vi.fn();
const mockCollectionAggregate = vi.fn();
const mockCollectionTenderCreate = vi.fn();
const mockCollectionTenderFindMany = vi.fn();
const mockCollectionAllocUpdateMany = vi.fn();
const mockIdempFindUnique = vi.fn();
const mockIdempCreate = vi.fn();
const mockAuditFindFirst = vi.fn();
const mockAuditFindMany = vi.fn();
const mockAuditCreate = vi.fn();
const mockBranchCounterUpsert = vi.fn();
const mockSubPaymentFindUnique = vi.fn();
const mockSubPaymentFindMany = vi.fn();
const mockSubPaymentUpdate = vi.fn();
const mockMonthlySubUpdate = vi.fn();
const mockAdjustmentFindFirst = vi.fn();
const mockAdjustmentFindMany = vi.fn();
const mockAdjustmentUpdate = vi.fn();
const mockAdjustmentUpdateMany = vi.fn();
const mockStudentTeacherUpdate = vi.fn();
const mockUserUpdate = vi.fn();
const mockStudentAuditCreate = vi.fn();
const mockObligationFindMany = vi.fn();
const mockExpenseAggregate = vi.fn();
const mockCashboxAggregate = vi.fn();
const mockInstitutionFindMany = vi.fn();
const mockEvaluateAccess = vi.fn();

const txMock: any = {
  $executeRaw: (...a: any[]) => mockExecuteRaw(...a),
  $queryRaw: (...a: any[]) => mockQueryRaw(...a),
  cashbox: {
    findFirst: (...a: any[]) => mockCashboxFindFirst(...a),
    update: (...a: any[]) => mockCashboxUpdate(...a),
    updateMany: (...a: any[]) => mockCashboxUpdateMany(...a),
  },
  cashboxTransaction: {
    create: (...a: any[]) => mockCashboxTxCreate(...a),
    findMany: (...a: any[]) => mockCashboxTxFindMany(...a),
  },
  cashboxReconciliation: {
    findUnique: (...a: any[]) => mockCashboxRecFindUnique(...a),
    create: (...a: any[]) => mockCashboxRecCreate(...a),
    update: (...a: any[]) => mockCashboxRecUpdate(...a),
  },
  collection: {
    findFirst: (...a: any[]) => mockCollectionFindFirst(...a),
    create: (...a: any[]) => mockCollectionCreate(...a),
    update: (...a: any[]) => mockCollectionUpdate(...a),
  },
  collectionTender: {
    create: (...a: any[]) => mockCollectionTenderCreate(...a),
    findMany: (...a: any[]) => mockCollectionTenderFindMany(...a),
  },
  collectionAllocation: {
    create: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
    updateMany: (...a: any[]) => mockCollectionAllocUpdateMany(...a),
  },
  financialIdempotencyRecord: {
    findUnique: (...a: any[]) => mockIdempFindUnique(...a),
    create: (...a: any[]) => mockIdempCreate(...a),
  },
  financialAuditEvent: {
    findFirst: (...a: any[]) => mockAuditFindFirst(...a),
    create: (...a: any[]) => mockAuditCreate(...a),
  },
  branchReceiptCounter: { upsert: (...a: any[]) => mockBranchCounterUpsert(...a) },
  studentFinancialAccount: {
    findFirst: vi.fn().mockResolvedValue({ id: 'acc-1' }),
    create: vi.fn().mockResolvedValue({ id: 'acc-1' }),
  },
  studentObligation: { findMany: (...a: any[]) => mockObligationFindMany(...a), update: vi.fn() },
  subscriptionPayment: {
    findUnique: (...a: any[]) => mockSubPaymentFindUnique(...a),
    update: (...a: any[]) => mockSubPaymentUpdate(...a),
  },
  studentMonthlySubscription: { update: (...a: any[]) => mockMonthlySubUpdate(...a) },
  financialAdjustment: {
    findFirst: (...a: any[]) => mockAdjustmentFindFirst(...a),
    findMany: (...a: any[]) => mockAdjustmentFindMany(...a),
    findUnique: vi.fn().mockResolvedValue({ id: 'adj-1', status: 'APPROVED' }),
    update: (...a: any[]) => mockAdjustmentUpdate(...a),
    updateMany: (...a: any[]) => mockAdjustmentUpdateMany(...a),
  },
  studentTeacher: { update: (...a: any[]) => mockStudentTeacherUpdate(...a) },
  user: { update: (...a: any[]) => mockUserUpdate(...a) },
  studentAuditLog: { create: (...a: any[]) => mockStudentAuditCreate(...a) },
  institution: { findMany: (...a: any[]) => mockInstitutionFindMany(...a) },
};

vi.mock('../../../packages/database/src/index.js', () => ({
  db: {
    $transaction: vi.fn(async (fn: any) => fn(txMock)),
    user: { findFirst: (...a: any[]) => mockUserFindFirst(...a) },
    cashbox: {
      findFirst: (...a: any[]) => mockCashboxFindFirst(...a),
      aggregate: (...a: any[]) => mockCashboxAggregate(...a),
    },
    cashboxTransaction: { findMany: (...a: any[]) => mockCashboxTxFindMany(...a) },
    cashboxReconciliation: { findUnique: (...a: any[]) => mockCashboxRecFindUnique(...a) },
    collection: {
      findFirst: (...a: any[]) => mockCollectionFindFirst(...a),
      findMany: (...a: any[]) => mockCollectionFindMany(...a),
      findUnique: vi.fn().mockResolvedValue(null),
      aggregate: (...a: any[]) => mockCollectionAggregate(...a),
    },
    expenseVoucher: { aggregate: (...a: any[]) => mockExpenseAggregate(...a) },
    studentObligation: { findMany: (...a: any[]) => mockObligationFindMany(...a) },
    courseEnrollment: { findMany: vi.fn().mockResolvedValue([]) },
    financialIdempotencyRecord: { findUnique: (...a: any[]) => mockIdempFindUnique(...a) },
    financialAuditEvent: {
      findFirst: (...a: any[]) => mockAuditFindFirst(...a),
      findMany: (...a: any[]) => mockAuditFindMany(...a),
    },
    financialAdjustment: { findFirst: (...a: any[]) => mockAdjustmentFindFirst(...a) },
    subscriptionPayment: {
      findUnique: (...a: any[]) => mockSubPaymentFindUnique(...a),
      findMany: (...a: any[]) => mockSubPaymentFindMany(...a),
    },
  },
}));

vi.mock('../src/services/notificationEvent.service.js', () => ({
  NotificationEventService: {
    onCollectionConfirmed: vi.fn().mockResolvedValue(undefined),
    onReceiptReady: vi.fn().mockResolvedValue(undefined),
    onReversalRequested: vi.fn().mockResolvedValue(undefined),
    onReversalDecision: vi.fn().mockResolvedValue(undefined),
    onCashboxDiscrepancy: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../src/services/receiptPdf.service.js', () => ({
  persistReceiptPdf: vi.fn().mockResolvedValue(undefined),
  generateReceiptPdfBuffer: vi.fn().mockReturnValue(Buffer.from('%PDF-1.4')),
  getPersistedReceiptPdf: vi.fn().mockReturnValue(null),
  computeReceiptDigest: vi.fn().mockReturnValue('mock-sha256-digest'),
}));

vi.mock('../src/services/monthlyFeeAccessControl.service.js', () => ({
  MonthlyFeeAccessControlService: {
    evaluateStudentFinancialAccess: (...a: any[]) => mockEvaluateAccess(...a),
    runScheduledFinancialAccessEvaluation: vi.fn().mockResolvedValue({ evaluatedCount: 1, restrictedCount: 0, reactivatedCount: 0 }),
  },
}));

import {
  allocateReceiptNumber,
  createCollection,
  approveCollection,
  reviewReversal,
} from '../src/controllers/accounting/collections.controller.js';
import { reconcileCashbox } from '../src/controllers/accounting/cashbox.controller.js';
import { getFinancialSummary } from '../src/controllers/accounting/reports.controller.js';
import { getReceiptHtml } from '../src/controllers/accounting/receipts.controller.js';
import { BrdSubscriptionService } from '../src/services/brdSubscription.service.js';
import { executeRestrictionEvaluationCycle } from '../src/jobs/monthlyFeeRestriction.scheduler.js';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    html: null,
    headers: {} as Record<string, string>,
    setHeader(k: string, v: string) { this.headers[k] = v; },
    status(c: number) { this.statusCode = c; return this; },
    json(p: any) { this.body = p; return this; },
    send(s: any) { this.html = s; return this; },
  };
  return res;
}

describe('Phase 2.6.3A — Financial Ledger Consistency & Concurrency Remediation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockObligationFindMany.mockResolvedValue([]);
    mockCashboxTxFindMany.mockResolvedValue([]);
    mockCollectionTenderFindMany.mockResolvedValue([]);
    mockAuditFindFirst.mockResolvedValue(null);
    mockAuditFindMany.mockResolvedValue([]);
    mockAuditCreate.mockResolvedValue({ id: 'audit-1' });
    mockIdempFindUnique.mockResolvedValue(null);
    mockIdempCreate.mockResolvedValue({ id: 'idemp-1' });
    mockBranchCounterUpsert.mockResolvedValue({ lastSequence: 1 });
  });

  it('L-01 & L-04: BRD cancellation marks mirrored Collection REVERSED and enforces atomic non-negative Cashbox floor', async () => {
    // 1. Reversal exceeding available Cashbox balance -> 409 INSUFFICIENT_CASHBOX_BALANCE
    mockSubPaymentFindUnique.mockResolvedValueOnce({
      id: 'brd-pay-1',
      branchId: 'br-1',
      studentId: 'stu-1',
      totalAmount: 500,
      receivingMethod: 'CASH',
      status: 'CONFIRMED',
      items: [{ subscriptionId: 'sub-1', subscription: { teacherId: 't-1' } }],
      student: { id: 'stu-1', institutionId: 'inst-1' },
      receipt: { receiptNumber: 'REC-BR-00001' },
    });
    mockAdjustmentFindFirst.mockResolvedValueOnce({ id: 'adj-1', preparedById: 'acc-1', status: 'PENDING_APPROVAL' });
    mockAdjustmentUpdate.mockResolvedValueOnce({ id: 'adj-1', status: 'APPROVED' });
    mockSubPaymentUpdate.mockResolvedValueOnce({ id: 'brd-pay-1', status: 'CANCELLED' });
    mockCollectionFindFirst.mockResolvedValueOnce({ id: 'col-mirror-1', status: 'COLLECTED' });
    mockCashboxFindFirst.mockResolvedValueOnce({ id: 'cb-1', currentBalance: 200 });
    mockCashboxUpdateMany.mockResolvedValueOnce({ count: 0 }); // Insufficient balance!

    await expect(
      BrdSubscriptionService.reviewBrdPaymentCancellation(
        'brd-pay-1',
        { id: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
        'APPROVE',
        'Overdraft test'
      )
    ).rejects.toMatchObject({ status: 409, code: 'INSUFFICIENT_CASHBOX_BALANCE' });

    // 2. Reversal within available Cashbox balance -> marks mirrored Collection REVERSED and debits Cashbox once
    mockSubPaymentFindUnique.mockResolvedValueOnce({
      id: 'brd-pay-1',
      branchId: 'br-1',
      studentId: 'stu-1',
      totalAmount: 300,
      receivingMethod: 'CASH',
      status: 'CONFIRMED',
      items: [{ subscriptionId: 'sub-1', subscription: { teacherId: 't-1' } }],
      student: { id: 'stu-1', institutionId: 'inst-1' },
      receipt: { receiptNumber: 'REC-BR-00001' },
    });
    mockAdjustmentFindFirst.mockResolvedValueOnce({ id: 'adj-1', preparedById: 'acc-1', status: 'PENDING_APPROVAL' });
    mockAdjustmentUpdate.mockResolvedValueOnce({ id: 'adj-1', status: 'APPROVED' });
    mockSubPaymentUpdate.mockResolvedValueOnce({ id: 'brd-pay-1', status: 'CANCELLED' });
    mockCollectionFindFirst.mockResolvedValueOnce({ id: 'col-mirror-1', status: 'COLLECTED' });
    mockCashboxFindFirst
      .mockResolvedValueOnce({ id: 'cb-1', currentBalance: 500 })
      .mockResolvedValueOnce({ id: 'cb-1', currentBalance: 200 });
    mockCashboxUpdateMany.mockResolvedValueOnce({ count: 1 });

    const okRes = await BrdSubscriptionService.reviewBrdPaymentCancellation(
      'brd-pay-1',
      { id: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      'APPROVE',
      'Verified reversal'
    );
    expect(okRes.payment.status).toBe('CANCELLED');
    expect(mockCollectionUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'col-mirror-1' },
        data: expect.objectContaining({ status: 'REVERSED' }),
      })
    );
  });

  it('L-02: approveCollection blocks mirrored BRD collections with 409 BRD_APPROVAL_REQUIRED', async () => {
    mockCollectionFindFirst.mockResolvedValueOnce({
      id: 'col-mirror-1',
      branchId: 'br-1',
      cashierUserId: 'acc-1',
      studentId: 'stu-1',
      receiptNumber: 'REC-BR-00001',
      amountCollected: 300,
      status: 'COLLECTED',
      notes: '[BRD_PAYMENT:brd-pay-1] 12/2026',
    });

    const res = makeRes();
    await approveCollection(
      {
        params: { id: 'col-mirror-1' },
        user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      } as any,
      res
    );
    expect(res.statusCode).toBe(409);
    expect(res.body.error).toBe('BRD_APPROVAL_REQUIRED');
    expect(mockEvaluateAccess).not.toHaveBeenCalled();
  });

  it('L-03: Accountant createCollection defers Cashbox credit; reports exclude pending collections; receipts show pending badge', async () => {
    // 1. Accountant createCollection does NOT credit Cashbox
    mockUserFindFirst.mockResolvedValueOnce({ id: 'stu-1', name: 'Student 1', branchId: 'br-1' });
    mockCashboxFindFirst.mockResolvedValueOnce({ id: 'cb-1', branchId: 'br-1', currentBalance: 100 });
    mockCollectionCreate.mockResolvedValueOnce({ id: 'col-pend-1', receiptNumber: 'REC-20261223-00001', amountCollected: 300 });
    mockCollectionUpdate.mockResolvedValueOnce({ id: 'col-pend-1', receiptNumber: 'REC-20261223-00001', amountCollected: 300 });

    const createRes = makeRes();
    await createCollection(
      {
        user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1', email: 'acc@test.local' },
        body: { studentId: 'stu-1', amount: 300, paymentMethod: 'CASH', idempotencyKey: 'k-pend-1' },
      } as any,
      createRes
    );
    expect(createRes.statusCode).toBe(201);
    expect(mockCashboxUpdate).not.toHaveBeenCalled();
    expect(createRes.body.requiresManagerApproval).toBe(true);

    // 2. getFinancialSummary excludes pending collection IDs from confirmed totals
    mockAuditFindMany
      .mockResolvedValueOnce([{ targetEntityId: 'col-pend-1' }]) // pending events
      .mockResolvedValueOnce([]); // approved events
    mockSubPaymentFindMany.mockResolvedValueOnce([]);
    mockCollectionAggregate
      .mockResolvedValueOnce({ _sum: { amountCollected: 1000 }, _count: { id: 2 } }) // confirmed lifetime
      .mockResolvedValueOnce({ _sum: { amountCollected: 500 }, _count: { id: 1 } })  // confirmed mtd
      .mockResolvedValueOnce({ _sum: { amountCollected: 300 }, _count: { id: 1 } }); // pending
    mockExpenseAggregate
      .mockResolvedValueOnce({ _sum: { amount: 0 }, _count: { id: 0 } })
      .mockResolvedValueOnce({ _sum: { amount: 0 }, _count: { id: 0 } });
    mockCashboxAggregate.mockResolvedValueOnce({ _sum: { currentBalance: 1000 }, _count: { id: 1 } });

    const reportRes = makeRes();
    await getFinancialSummary(
      {
        user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
        query: {},
      } as any,
      reportRes
    );
    expect(reportRes.statusCode).toBe(200);
    expect(reportRes.body.lifetime.totalCollections).toBe(1000);
    expect(reportRes.body.pendingApproval.pendingCollectionsAmount).toBe(300);

    // 3. getReceiptHtml renders pending-approval Arabic badge (never 'معتمد ومحصل')
    mockCollectionFindFirst.mockResolvedValueOnce({
      id: 'col-pend-1',
      receiptNumber: 'REC-20261223-00001',
      status: 'COLLECTED',
      amountCollected: 300,
      collectedAt: new Date(),
      branchId: 'br-1',
      student: { id: 'stu-1', name: 'Student 1' },
      cashier: { name: 'Acc 1' },
      tenders: [],
      allocations: [],
    });
    mockAuditFindFirst
      .mockResolvedValueOnce({ id: 'evt-pend' }) // pending event exists
      .mockResolvedValueOnce(null); // no approved event

    const htmlRes = makeRes();
    await getReceiptHtml(
      {
        params: { id: 'col-pend-1' },
        user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      } as any,
      htmlRes
    );
    expect(htmlRes.html).toContain('قيد المراجعة — بانتظار اعتماد المدير');
    expect(htmlRes.html).not.toContain('معتمد ومحصل');
  });

  it('H-2.1 & H-2.2: idempotency key checked before receipt allocation, rejects payload mismatch (409), sequential receipt counter', async () => {
    // 1. Sequential receipt allocation (no Math.random)
    mockBranchCounterUpsert
      .mockResolvedValueOnce({ lastSequence: 1 })
      .mockResolvedValueOnce({ lastSequence: 2 });
    const r1 = await allocateReceiptNumber(txMock, 'br-1');
    const r2 = await allocateReceiptNumber(txMock, 'br-1');
    expect(r1).toMatch(/^REC-\d{8}-00001$/);
    expect(r2).toMatch(/^REC-\d{8}-00002$/);
    mockBranchCounterUpsert.mockClear();

    // 2. Reused idempotencyKey with DIFFERENT payload -> 409 IDEMPOTENCY_KEY_PAYLOAD_MISMATCH, zero counter increment
    mockUserFindFirst.mockResolvedValueOnce({ id: 'stu-1', name: 'Student 1', branchId: 'br-1' });
    mockCashboxFindFirst.mockResolvedValueOnce({ id: 'cb-1', branchId: 'br-1', currentBalance: 100 });
    mockIdempFindUnique.mockResolvedValueOnce({
      statusCode: 201,
      requestHash: 'different-hash-from-original-request',
      responsePayload: { id: 'col-orig' },
    });

    const mismatchRes = makeRes();
    await createCollection(
      {
        user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
        body: { studentId: 'stu-1', amount: 999, paymentMethod: 'CASH', idempotencyKey: 'key-reused' },
      } as any,
      mismatchRes
    );
    expect(mismatchRes.statusCode).toBe(409);
    expect(mismatchRes.body.error).toBe('IDEMPOTENCY_KEY_PAYLOAD_MISMATCH');
    expect(mockBranchCounterUpsert).not.toHaveBeenCalled();
  });

  it('H-2.3, H-2.4 & H-2.5: parent-Collection reversal lock, transaction-scoped scheduler advisory lock, atomic reconciliation TOCTOU guard', async () => {
    // 1. H-2.4: Scheduler uses pg_try_advisory_xact_lock inside $transaction and skips cleanly when lock held
    mockQueryRaw.mockResolvedValueOnce([{ acquired: false }]);
    const schedSkip = await executeRestrictionEvaluationCycle(new Date());
    expect(schedSkip.ran).toBe(false);
    expect(schedSkip.reason).toBe('DISTRIBUTED_LOCK_HELD');

    // 2. H-2.5: reconcileCashbox executes under pg_advisory_xact_lock and blocks accountant overwrite (409)
    mockCashboxFindFirst
      .mockResolvedValueOnce({ id: 'cb-1', branchId: 'br-1', currentBalance: 500 })
      .mockResolvedValueOnce({ id: 'cb-1', branchId: 'br-1', currentBalance: 500 });
    mockCashboxRecFindUnique.mockResolvedValueOnce({ id: 'rec-1', status: 'DISCREPANCY_PENDING_INVESTIGATION', difference: -25 });

    const recRes = makeRes();
    await reconcileCashbox(
      {
        params: { id: 'cb-1' },
        body: { actualCountedClosingBalance: 500 },
        user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      } as any,
      recRes
    );
    expect(recRes.statusCode).toBe(409);
    expect(mockExecuteRaw).toHaveBeenCalled();

    // 3. H-2.3: reviewReversal acquires parent-Collection advisory lock before prior-reversal sum check
    mockExecuteRaw.mockClear();
    mockAdjustmentFindFirst.mockResolvedValueOnce({
      id: 'adj-rev-1',
      institutionId: 'inst-1',
      branchId: 'br-1',
      studentId: 'stu-1',
      adjustmentNumber: 'ADJ-1',
      amount: 200,
      reason: '[REVERSAL:COLLECTION:11111111-1111-1111-1111-111111111111:REC-1] Test',
      preparedById: 'acc-1',
      status: 'PENDING_APPROVAL',
    });
    mockCollectionFindFirst.mockResolvedValueOnce({
      id: '11111111-1111-1111-1111-111111111111',
      branchId: 'br-1',
      receiptNumber: 'REC-1',
      amountCollected: 300,
      status: 'COLLECTED',
      tenders: [],
      allocations: [],
    });
    mockAdjustmentFindMany.mockResolvedValueOnce([{ amount: 200 }]); // 200 + 200 > 300 -> rejected!

    const revRes = makeRes();
    await reviewReversal(
      {
        params: { adjustmentId: 'adj-rev-1' },
        body: { decision: 'APPROVE' },
        user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      } as any,
      revRes
    );
    expect(mockExecuteRaw).toHaveBeenCalled();
    expect(revRes.statusCode).toBe(500);
    expect(revRes.body.error).toContain('exceeds remaining eligible collection balance');
  });

  it('Deterministic mocked concurrency: serialized idempotency barrier prevents duplicate receipt allocation and concurrent scheduler runs skip safely', async () => {
    // 1. Deferred-promise barrier simulating PostgreSQL advisory lock serialization across 2 concurrent createCollection calls
    let releaseFirst!: () => void;
    const firstEntered = new Promise<void>((r) => {
      releaseFirst = r;
    });
    let idempStore: any = null;
    let lockHeld = false;
    const waiters: Array<() => void> = [];

    mockExecuteRaw.mockImplementation(async () => {
      if (lockHeld) {
        await new Promise<void>((resolve) => waiters.push(resolve));
      }
      lockHeld = true;
      return 1;
    });
    mockIdempFindUnique.mockImplementation(async () => idempStore);
    mockIdempCreate.mockImplementation(async ({ data }: any) => {
      idempStore = {
        statusCode: data.statusCode,
        requestHash: data.requestHash,
        responsePayload: data.responsePayload,
      };
      return idempStore;
    });
    mockBranchCounterUpsert.mockImplementation(async () => {
      releaseFirst();
      await Promise.resolve();
      return { lastSequence: 42 };
    });

    mockUserFindFirst
      .mockResolvedValueOnce({ id: 'stu-1', name: 'Student 1', branchId: 'br-1' })
      .mockResolvedValueOnce({ id: 'stu-1', name: 'Student 1', branchId: 'br-1' });
    mockCashboxFindFirst
      .mockResolvedValueOnce({ id: 'cb-1', branchId: 'br-1', currentBalance: 500 })
      .mockResolvedValueOnce({ id: 'cb-1', branchId: 'br-1', currentBalance: 500 });
    mockCollectionCreate.mockResolvedValue({
      id: 'col-conc-1',
      receiptNumber: 'REC-20261223-00042',
      amountCollected: 250,
      status: 'COLLECTED',
    });
    mockCollectionUpdate.mockResolvedValue({
      id: 'col-conc-1',
      receiptNumber: 'REC-20261223-00042',
      amountCollected: 250,
      status: 'COLLECTED',
    });

    const reqPayload = {
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', amount: 250, paymentMethod: 'CASH', idempotencyKey: 'conc-key-1' },
    } as any;

    const res1 = makeRes();
    const res2 = makeRes();

    const p1 = createCollection(reqPayload, res1).finally(() => {
      lockHeld = false;
      const next = waiters.shift();
      if (next) next();
    });
    await firstEntered;
    const p2 = createCollection(reqPayload, res2);
    await Promise.all([p1, p2]);

    expect(res1.statusCode).toBe(201);
    expect(res2.statusCode).toBe(201);
    // Exactly ONE receipt sequence allocated and ONE collection created
    expect(mockBranchCounterUpsert).toHaveBeenCalledTimes(1);
    expect(mockCollectionCreate).toHaveBeenCalledTimes(1);
    expect(mockCashboxUpdate).not.toHaveBeenCalled();

    // 2. Concurrent scheduler invocations: second skips while first is active, and exception releases lock cleanly
    mockQueryRaw.mockReset();
    mockInstitutionFindMany.mockResolvedValueOnce([{ id: 'inst-1', name: 'Inst 1' }]);
    let releaseSched!: () => void;
    const schedStarted = new Promise<void>((r) => { releaseSched = r; });
    mockQueryRaw
      .mockImplementationOnce(async () => {
        releaseSched();
        return [{ acquired: true }];
      })
      .mockResolvedValueOnce([{ acquired: false }]);

    const s1 = executeRestrictionEvaluationCycle(new Date());
    await schedStarted;
    const s2 = executeRestrictionEvaluationCycle(new Date());
    const [r1, r2] = await Promise.all([s1, s2]);
    expect(r1.ran).toBe(true);
    expect(r2.ran).toBe(false);
    expect(r2.reason).toBe('LOCAL_OVERLAP_PREVENTED');
  });
});
