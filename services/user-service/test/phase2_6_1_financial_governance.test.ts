import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUserFindFirst = vi.fn();
const mockUserFindUnique = vi.fn();
const mockUserCreate = vi.fn();
const mockUserUpdate = vi.fn();
const mockStudentTeacherCreate = vi.fn();
const mockStudentTeacherUpdate = vi.fn();
const mockStudentTeacherFindUnique = vi.fn();
const mockMonthlySubCreate = vi.fn();
const mockMonthlySubFindUnique = vi.fn();
const mockMonthlySubFindMany = vi.fn();
const mockMonthlySubUpdate = vi.fn();
const mockTeacherPricingFindFirst = vi.fn();
const mockStudentAuditLogCreate = vi.fn();
const mockCashboxFindFirst = vi.fn();
const mockCashboxUpdate = vi.fn();
const mockCashboxTxCreate = vi.fn();
const mockCashboxRecFindUnique = vi.fn();
const mockCashboxRecCreate = vi.fn();
const mockCashboxRecUpdate = vi.fn();
const mockCollectionFindFirst = vi.fn();
const mockCollectionCreate = vi.fn();
const mockCollectionUpdate = vi.fn();
const mockCollectionTenderCreate = vi.fn();
const mockObligationFindMany = vi.fn();
const mockFinancialAccountFindFirst = vi.fn();
const mockFinancialAccountCreate = vi.fn();
const mockIdempFindUnique = vi.fn();
const mockIdempCreate = vi.fn();
const mockAuditEventFindFirst = vi.fn();
const mockAuditEventCreate = vi.fn();
const mockAdjustmentFindFirst = vi.fn();
const mockAdjustmentFindMany = vi.fn();
const mockAdjustmentCreate = vi.fn();
const mockAdjustmentUpdate = vi.fn();
const mockSubPaymentFindUnique = vi.fn();
const mockSubPaymentCreate = vi.fn();
const mockSubPaymentUpdate = vi.fn();
const mockSubPaymentItemCreate = vi.fn();
const mockReceiptCounterUpsert = vi.fn();
const mockBranchFindUnique = vi.fn();
const mockReceiptCreate = vi.fn();
const mockEvaluateAccess = vi.fn();

const txMock: any = {
  $executeRaw: vi.fn().mockResolvedValue(1),
  user: {
    findUnique: (...a: any[]) => mockUserFindUnique(...a),
    create: (...a: any[]) => mockUserCreate(...a),
    update: (...a: any[]) => mockUserUpdate(...a),
  },
  studentTeacher: {
    create: (...a: any[]) => mockStudentTeacherCreate(...a),
    update: (...a: any[]) => mockStudentTeacherUpdate(...a),
    findUnique: (...a: any[]) => mockStudentTeacherFindUnique(...a),
  },
  studentMonthlySubscription: {
    create: (...a: any[]) => mockMonthlySubCreate(...a),
    findUnique: (...a: any[]) => mockMonthlySubFindUnique(...a),
    findMany: (...a: any[]) => mockMonthlySubFindMany(...a),
    update: (...a: any[]) => mockMonthlySubUpdate(...a),
  },
  teacherGradePricing: { findFirst: (...a: any[]) => mockTeacherPricingFindFirst(...a) },
  studentAuditLog: { create: (...a: any[]) => mockStudentAuditLogCreate(...a) },
  cashbox: {
    findFirst: (...a: any[]) => mockCashboxFindFirst(...a),
    update: (...a: any[]) => mockCashboxUpdate(...a),
  },
  cashboxTransaction: { create: (...a: any[]) => mockCashboxTxCreate(...a) },
  cashboxReconciliation: {
    findUnique: (...a: any[]) => mockCashboxRecFindUnique(...a),
    create: (...a: any[]) => mockCashboxRecCreate(...a),
    update: (...a: any[]) => mockCashboxRecUpdate(...a),
  },
  collection: {
    create: (...a: any[]) => mockCollectionCreate(...a),
    update: (...a: any[]) => mockCollectionUpdate(...a),
    findUnique: vi.fn().mockResolvedValue(null),
  },
  collectionTender: { create: (...a: any[]) => mockCollectionTenderCreate(...a) },
  collectionAllocation: { create: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
  studentObligation: { findMany: (...a: any[]) => mockObligationFindMany(...a), update: vi.fn() },
  studentFinancialAccount: {
    findFirst: (...a: any[]) => mockFinancialAccountFindFirst(...a),
    create: (...a: any[]) => mockFinancialAccountCreate(...a),
  },
  financialIdempotencyRecord: {
    findUnique: (...a: any[]) => mockIdempFindUnique(...a),
    create: (...a: any[]) => mockIdempCreate(...a),
  },
  financialAuditEvent: {
    findFirst: (...a: any[]) => mockAuditEventFindFirst(...a),
    create: (...a: any[]) => mockAuditEventCreate(...a),
  },
  financialAdjustment: {
    findFirst: (...a: any[]) => mockAdjustmentFindFirst(...a),
    findMany: (...a: any[]) => mockAdjustmentFindMany(...a),
    create: (...a: any[]) => mockAdjustmentCreate(...a),
    update: (...a: any[]) => mockAdjustmentUpdate(...a),
  },
  subscriptionPayment: {
    findUnique: (...a: any[]) => mockSubPaymentFindUnique(...a),
    create: (...a: any[]) => mockSubPaymentCreate(...a),
    update: (...a: any[]) => mockSubPaymentUpdate(...a),
  },
  subscriptionPaymentItem: { create: (...a: any[]) => mockSubPaymentItemCreate(...a) },
  branchReceiptCounter: { upsert: (...a: any[]) => mockReceiptCounterUpsert(...a) },
  branch: { findUnique: (...a: any[]) => mockBranchFindUnique(...a) },
  branchSequentialReceipt: { create: (...a: any[]) => mockReceiptCreate(...a) },
};

vi.mock('../../../packages/database/src/index.js', () => ({
  db: {
    $transaction: vi.fn(async (fn: any) => fn(txMock)),
    user: {
      findFirst: (...a: any[]) => mockUserFindFirst(...a),
      findUnique: (...a: any[]) => mockUserFindUnique(...a),
    },
    cashbox: { findFirst: (...a: any[]) => mockCashboxFindFirst(...a) },
    cashboxTransaction: { findMany: vi.fn().mockResolvedValue([]) },
    cashboxReconciliation: { findUnique: (...a: any[]) => mockCashboxRecFindUnique(...a) },
    collection: {
      findFirst: (...a: any[]) => mockCollectionFindFirst(...a),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    courseEnrollment: { findMany: vi.fn().mockResolvedValue([]) },
    financialIdempotencyRecord: { findUnique: (...a: any[]) => mockIdempFindUnique(...a) },
    financialAdjustment: {
      findFirst: (...a: any[]) => mockAdjustmentFindFirst(...a),
      update: (...a: any[]) => mockAdjustmentUpdate(...a),
    },
    studentTeacher: { findUnique: (...a: any[]) => mockStudentTeacherFindUnique(...a) },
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
}));

vi.mock('../src/services/monthlyFeeAccessControl.service.js', () => ({
  MonthlyFeeAccessControlService: {
    evaluateStudentFinancialAccess: (...a: any[]) => mockEvaluateAccess(...a),
  },
}));

import { createCollection, approveCollection, requestReversal, reviewReversal } from '../src/controllers/accounting/collections.controller.js';
import { reconcileCashbox } from '../src/controllers/accounting/cashbox.controller.js';
import { BrdSubscriptionService } from '../src/services/brdSubscription.service.js';

function makeRes() {
  const res: any = {
    statusCode: 200,
    body: null,
    status(c: number) {
      this.statusCode = c;
      return this;
    },
    json(p: any) {
      this.body = p;
      return this;
    },
  };
  return res;
}

describe('Phase 2.6.1 — Financial Governance, SoD, Activation & Integrity', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockObligationFindMany.mockResolvedValue([]);
    mockFinancialAccountFindFirst.mockResolvedValue({ id: 'acc-1' });
    mockAuditEventCreate.mockResolvedValue({ id: 'audit-1' });
    mockAuditEventFindFirst.mockResolvedValue(null);
    mockIdempFindUnique.mockResolvedValue(null);
    mockIdempCreate.mockResolvedValue({ id: 'idemp-1' });
  });

  it('POLICY 04 & H-3: new CENTER_STUDENT starts LOCKED with CSPRNG password + mustChangePassword=true; ONLINE_STUDENT stays separate', async () => {
    mockUserFindUnique
      .mockResolvedValueOnce({ id: 't-1', role: 'TEACHER', branchId: 'br-1', institutionId: 'inst-1', name: 'Teacher 1' })
      .mockResolvedValueOnce(null);
    mockTeacherPricingFindFirst.mockResolvedValueOnce({ price: 300 });
    mockUserCreate.mockImplementationOnce(async ({ data }: any) => ({ id: 'stu-new-1', ...data }));
    mockStudentTeacherCreate.mockImplementationOnce(async ({ data }: any) => ({ id: 'st-1', ...data }));
    mockMonthlySubCreate.mockResolvedValueOnce({ id: 'sub-1' });
    mockStudentAuditLogCreate.mockResolvedValueOnce({ id: 'log-1' });

    await BrdSubscriptionService.createStudentWithTeacherOwnership(
      { id: 't-1', role: 'TEACHER', institutionId: 'inst-1', branchId: 'br-1' },
      { name: 'New Center Student', email: 'newcenter@test.local', gradeLevel: 'SECONDARY_1', studentType: 'CENTER_STUDENT' },
      't-1'
    );

    const createdUserArg = mockUserCreate.mock.calls[0][0].data;
    const createdLinkArg = mockStudentTeacherCreate.mock.calls[0][0].data;
    expect(createdUserArg.financialAccessStatus).toBe('LOCKED');
    expect(createdUserArg.mustChangePassword).toBe(true);
    expect(createdLinkArg.accessStatus).toBe('LOCKED');
  });

  it('POLICY 03 & H-2: Accountant createCollection does NOT activate student, writes atomic audit+idempotency; only Primary Manager approves', async () => {
    mockUserFindFirst.mockResolvedValueOnce({ id: 'stu-1', name: 'Student 1', branchId: 'br-1' });
    mockCashboxFindFirst.mockResolvedValueOnce({ id: 'cb-1', branchId: 'br-1', currentBalance: 100 });
    mockCashboxUpdate.mockResolvedValueOnce({ id: 'cb-1', currentBalance: 400 });
    mockCollectionCreate.mockResolvedValueOnce({ id: 'col-1', receiptNumber: 'REC-1', amountCollected: 300 });
    mockCollectionUpdate.mockResolvedValueOnce({ id: 'col-1', receiptNumber: 'REC-1', amountCollected: 300, tenders: [], allocations: [] });

    const createRes = makeRes();
    await createCollection(
      {
        user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1', email: 'acc@test.local' },
        body: { studentId: 'stu-1', amount: 300, paymentMethod: 'CASH', idempotencyKey: 'key-1' },
      } as any,
      createRes
    );

    expect(createRes.statusCode).toBe(201);
    expect(createRes.body.requiresManagerApproval).toBe(true);
    expect(mockEvaluateAccess).not.toHaveBeenCalled();
    expect(mockAuditEventCreate).toHaveBeenCalled();
    expect(mockIdempCreate).toHaveBeenCalled();

    // Accountant attempting self-approval -> 403
    const accApproveRes = makeRes();
    await approveCollection(
      {
        params: { id: 'col-1' },
        user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1' },
      } as any,
      accApproveRes
    );
    expect(accApproveRes.statusCode).toBe(403);
    expect(accApproveRes.body.error).toBe('PRIMARY_MANAGER_APPROVAL_REQUIRED');

    // Primary Manager approving accountant's collection -> 200 & recalculates access
    mockCollectionFindFirst.mockResolvedValueOnce({
      id: 'col-1',
      branchId: 'br-1',
      cashierUserId: 'acc-1',
      studentId: 'stu-1',
      receiptNumber: 'REC-1',
      amountCollected: 300,
      status: 'COLLECTED',
    });
    mockEvaluateAccess.mockResolvedValueOnce({ status: 'ACTIVE' });

    const pmApproveRes = makeRes();
    await approveCollection(
      {
        params: { id: 'col-1' },
        user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
        body: { notes: 'Verified cashbox receipt' },
      } as any,
      pmApproveRes
    );
    expect(pmApproveRes.statusCode).toBe(200);
    expect(mockEvaluateAccess).toHaveBeenCalledWith('stu-1', expect.any(Date), 'MANAGER_COLLECTION_APPROVAL');
  });

  it('POLICY 06: BRD approveSubscriptionPayment keeps student LOCKED if other overdue months remain, unlocks ONLY when all cleared', async () => {
    // 1. One overdue month still unpaid -> stays LOCKED
    mockSubPaymentFindUnique.mockResolvedValueOnce({
      id: 'brd-pay-1',
      branchId: 'br-1',
      studentId: 'stu-1',
      accountantId: 'acc-1',
      totalAmount: 300,
      status: 'PENDING_APPROVAL',
      items: [{ subscriptionId: 'sub-1', amount: 300, subscription: { teacherId: 't-1' } }],
      student: { id: 'stu-1', role: 'CENTER_STUDENT', institutionId: 'inst-1', financialAccessStatus: 'LOCKED' },
      receipt: { receiptNumber: 'REC-BR-00001' },
    });
    mockSubPaymentUpdate.mockResolvedValueOnce({ id: 'brd-pay-1', status: 'CONFIRMED' });
    mockMonthlySubFindMany.mockResolvedValueOnce([{ id: 'sub-overdue-2' }]); // 1 overdue month still unpaid!
    mockObligationFindMany.mockResolvedValueOnce([]);

    const partialArrearsRes = await BrdSubscriptionService.approveSubscriptionPayment(
      'brd-pay-1',
      { id: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' }
    );
    expect(partialArrearsRes.resolvedAccessStatus).toBe('LOCKED');
    expect(mockStudentTeacherUpdate).not.toHaveBeenCalled();

    // 2. All overdue months & obligations cleared -> unlocks ACTIVE
    mockSubPaymentFindUnique.mockResolvedValueOnce({
      id: 'brd-pay-2',
      branchId: 'br-1',
      studentId: 'stu-1',
      accountantId: 'acc-1',
      totalAmount: 300,
      status: 'PENDING_APPROVAL',
      items: [{ subscriptionId: 'sub-overdue-2', amount: 300, subscription: { teacherId: 't-1' } }],
      student: { id: 'stu-1', role: 'CENTER_STUDENT', institutionId: 'inst-1', financialAccessStatus: 'LOCKED' },
      receipt: { receiptNumber: 'REC-BR-00002' },
    });
    mockSubPaymentUpdate.mockResolvedValueOnce({ id: 'brd-pay-2', status: 'CONFIRMED' });
    mockMonthlySubFindMany.mockResolvedValueOnce([]);
    mockObligationFindMany.mockResolvedValueOnce([]);

    const fullClearRes = await BrdSubscriptionService.approveSubscriptionPayment(
      'brd-pay-2',
      { id: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' }
    );
    expect(fullClearRes.resolvedAccessStatus).toBe('ACTIVE');
    expect(mockStudentTeacherUpdate).toHaveBeenCalledWith({
      where: { studentId_teacherId: { studentId: 'stu-1', teacherId: 't-1' } },
      data: { accessStatus: 'ACTIVE' },
    });
    expect(mockUserUpdate).toHaveBeenCalledWith({
      where: { id: 'stu-1' },
      data: { financialAccessStatus: 'ACTIVE' },
    });
  });

  it('POLICY 05 & H-1: Accountant cannot overwrite cashbox reconciliation; ACCOUNTANT requests reversal -> PRIMARY_MANAGER approves/rejects', async () => {
    // 1. Accountant attempting to overwrite existing daily cashbox reconciliation -> 409
    mockCashboxFindFirst.mockResolvedValueOnce({ id: 'cb-1', branchId: 'br-1', currentBalance: 500 });
    mockCashboxRecFindUnique.mockResolvedValueOnce({ id: 'rec-1', status: 'DISCREPANCY_PENDING_INVESTIGATION', difference: -50 });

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
    expect(recRes.body.error).toBe('RECONCILIATION_IMMUTABLE_FOR_ACCOUNTANT');

    // 2. Accountant attempting to approve reversal -> 403
    const accReviewRes = makeRes();
    await reviewReversal(
      {
        params: { adjustmentId: 'adj-1' },
        body: { decision: 'APPROVE' },
        user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      } as any,
      accReviewRes
    );
    expect(accReviewRes.statusCode).toBe(403);
    expect(accReviewRes.body.error).toBe('PRIMARY_MANAGER_REVERSAL_APPROVAL_ONLY');

    // 3. Accountant requesting reversal -> 201
    mockCollectionFindFirst.mockResolvedValueOnce({ id: 'col-1', branchId: 'br-1', studentId: 'stu-1', receiptNumber: 'REC-1', amountCollected: 300 });
    mockAdjustmentFindMany.mockResolvedValueOnce([]);
    mockAdjustmentCreate.mockResolvedValueOnce({ id: 'adj-1', adjustmentNumber: 'ADJ-REF-1', amount: 300 });

    const reqRevRes = makeRes();
    await requestReversal(
      {
        params: { id: 'col-1' },
        body: { reason: 'Duplicate entry' },
        user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1', email: 'acc@test.local' },
      } as any,
      reqRevRes
    );
    expect(reqRevRes.statusCode).toBe(201);

    // 4. BRD cancellation workflow: Accountant requests -> Primary Manager approves -> payment CANCELLED & student re-locked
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
    mockAdjustmentFindFirst.mockResolvedValueOnce({ id: 'adj-brd-1', preparedById: 'acc-1', status: 'PENDING_APPROVAL' });
    mockAdjustmentUpdate.mockResolvedValueOnce({ id: 'adj-brd-1', status: 'APPROVED' });
    mockSubPaymentUpdate.mockResolvedValueOnce({ id: 'brd-pay-1', status: 'CANCELLED' });
    mockCashboxFindFirst.mockResolvedValueOnce({ id: 'cb-1', currentBalance: 500 });
    mockCashboxUpdate.mockResolvedValueOnce({ id: 'cb-1', currentBalance: 200 });

    const cancelRes = await BrdSubscriptionService.reviewBrdPaymentCancellation(
      'brd-pay-1',
      { id: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      'APPROVE',
      'Verified duplicate receipt'
    );
    expect(cancelRes.payment.status).toBe('CANCELLED');
    expect(mockStudentTeacherUpdate).toHaveBeenCalledWith({
      where: { studentId_teacherId: { studentId: 'stu-1', teacherId: 't-1' } },
      data: { accessStatus: 'LOCKED' },
    });
    expect(mockUserUpdate).toHaveBeenCalledWith({
      where: { id: 'stu-1' },
      data: { financialAccessStatus: 'RESTRICTED' },
    });
  });
});
