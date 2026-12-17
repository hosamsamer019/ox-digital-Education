import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockDb = vi.hoisted(() => ({
  user: { findFirst: vi.fn(), findUnique: vi.fn() },
  branch: { findFirst: vi.fn() },
  centerGroup: { findFirst: vi.fn() },
  groupPricingAgreement: { findFirst: vi.fn() },
  studentTeacher: { findFirst: vi.fn() },
  teacherGradePricing: { findFirst: vi.fn() },
  collection: { findFirst: vi.fn() },
  financialAdjustment: { findMany: vi.fn(), findFirst: vi.fn() },
  expenseVoucher: { findFirst: vi.fn() },
  $transaction: vi.fn()
}));

vi.mock('../../../packages/database/src/index.js', () => ({
  db: mockDb
}));

import { resolveSafeReceiptPath } from '../src/services/receiptPdf.service.js';
import { createCollection, requestReversal, reviewReversal } from '../src/controllers/accounting/collections.controller.js';
import { createCashbox } from '../src/controllers/accounting/cashbox.controller.js';
import { createExpenseVoucher, disburseExpenseVoucher } from '../src/controllers/accounting/expenses.controller.js';
import { createStudentAgreement } from '../src/controllers/accounting/pricing.controller.js';
import { getFinancialRestrictionsList } from '../src/controllers/accounting/accessControl.controller.js';
import { getReceiptHtml } from '../src/controllers/accounting/receipts.controller.js';
import { NotificationEventService } from '../src/services/notificationEvent.service.js';
import { db } from '../../../packages/database/src/index.js';

function createMockRes() {
  const res: any = {};
  res.statusCode = 200;
  res.body = undefined;
  res.headers = {} as Record<string, any>;
  res.setHeader = vi.fn((k: string, v: any) => {
    res.headers[k] = v;
  });
  res.status = vi.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn((payload: any) => {
    res.body = payload;
    return res;
  });
  res.send = vi.fn((payload: any) => {
    res.body = payload;
    return res;
  });
  return res;
}

describe('Phase 1.2 Financial Security & Authorization Regression Suite (Unit/Mocked — No DB)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(NotificationEventService, 'onExpenseDisbursed').mockResolvedValue(undefined as any);
    vi.spyOn(NotificationEventService, 'onReversalRequested').mockResolvedValue(undefined as any);
    vi.spyOn(NotificationEventService, 'onReversalDecision').mockResolvedValue(undefined as any);
  });

  it('rejects negative, zero, NaN, and Infinity tender amounts and unsupported tender methods in createCollection', async () => {
    vi.spyOn(db.user, 'findFirst').mockResolvedValue({
      id: 'stu-1',
      name: 'Student A',
      phone: null,
      parentId: null,
      branchId: 'br-1'
    } as any);

    // Negative tender
    const resNeg = createMockRes();
    await createCollection({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', amount: 500, tenders: [{ tenderType: 'CASH', amount: 600 }, { tenderType: 'POS_CARD', amount: -100 }] }
    } as any, resNeg);
    expect(resNeg.statusCode).toBe(400);
    expect(resNeg.body?.error).toBe('INVALID_TENDER_AMOUNT');

    // Zero tender
    const resZero = createMockRes();
    await createCollection({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', amount: 500, tenders: [{ tenderType: 'CASH', amount: 500 }, { tenderType: 'POS_CARD', amount: 0 }] }
    } as any, resZero);
    expect(resZero.statusCode).toBe(400);
    expect(resZero.body?.error).toBe('INVALID_TENDER_AMOUNT');

    // NaN tender
    const resNaN = createMockRes();
    await createCollection({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', amount: 500, tenders: [{ tenderType: 'CASH', amount: 'not-a-number' }] }
    } as any, resNaN);
    expect(resNaN.statusCode).toBe(400);
    expect(resNaN.body?.error).toBe('INVALID_TENDER_AMOUNT');

    // Infinity collection amount
    const resInf = createMockRes();
    await createCollection({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', amount: 'Infinity' }
    } as any, resInf);
    expect(resInf.statusCode).toBe(400);

    // Unsupported tender method
    const resBadMethod = createMockRes();
    await createCollection({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', amount: 500, tenders: [{ tenderType: 'CRYPTO', amount: 500 }] }
    } as any, resBadMethod);
    expect(resBadMethod.statusCode).toBe(400);
    expect(resBadMethod.body?.error).toBe('INVALID_TENDER_METHOD');
  });

  it('rejects null student branch for Accountant and rejects multiple cashboxes in one collection', async () => {
    vi.spyOn(db.user, 'findFirst').mockResolvedValueOnce({
      id: 'stu-null-br',
      name: 'Unassigned Student',
      phone: null,
      parentId: null,
      branchId: null
    } as any);

    const resNullBr = createMockRes();
    await createCollection({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-null-br', amount: 200 }
    } as any, resNullBr);
    expect(resNullBr.statusCode).toBe(403);
    expect(resNullBr.body?.error).toBe('CROSS_BRANCH_ACCESS_DENIED');

    // Multiple distinct cashboxes across cash tenders
    vi.spyOn(db.user, 'findFirst').mockResolvedValueOnce({
      id: 'stu-1',
      name: 'Student A',
      phone: null,
      parentId: null,
      branchId: 'br-1'
    } as any);
    const resMultiCb = createMockRes();
    await createCollection({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: {
        studentId: 'stu-1',
        amount: 500,
        tenders: [
          { tenderType: 'cash', amount: 250, cashboxId: 'cb-1' },
          { tenderType: 'CASH', amount: 250, cashboxId: 'cb-2' }
        ]
      }
    } as any, resMultiCb);
    expect(resMultiCb.statusCode).toBe(400);
    expect(resMultiCb.body?.error).toBe('MULTIPLE_CASHBOXES_NOT_SUPPORTED');
  });

  it('blocks Accountant from independently creating a cashbox or custom pricing agreement', async () => {
    const resCb = createMockRes();
    await createCashbox({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { code: 'CB-99', name: 'Unauthorized Cashbox', branchId: 'br-1' }
    } as any, resCb);
    expect(resCb.statusCode).toBe(403);
    expect(resCb.body?.error).toBe('MANAGER_REQUIRED');

    const resPricing = createMockRes();
    await createStudentAgreement({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', catalogPrice: 500, discountAmount: 500 }
    } as any, resPricing);
    expect(resPricing.statusCode).toBe(403);
    expect(resPricing.body?.error).toBe('MANAGER_PRICING_AUTHORITY_REQUIRED');
  });

  it('rejects negative or excessive discounts and conflicting group vs grade pricing until Manager supplies reason', async () => {
    const resBadDiscount = createMockRes();
    await createStudentAgreement({
      user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', catalogPrice: 400, discountAmount: -50 }
    } as any, resBadDiscount);
    expect(resBadDiscount.statusCode).toBe(400);

    vi.spyOn(db.user, 'findFirst').mockResolvedValue({ id: 'stu-1', branchId: 'br-1', gradeLevel: 'SECONDARY_1' } as any);
    vi.spyOn(db.branch, 'findFirst').mockResolvedValue({ id: 'br-1' } as any);
    vi.spyOn(db.centerGroup, 'findFirst').mockResolvedValue({ id: 'grp-1' } as any);
    vi.spyOn(db.groupPricingAgreement, 'findFirst').mockResolvedValue({ id: 'gpa-1', effectivePrice: 400 } as any);
    vi.spyOn(db.studentTeacher, 'findFirst').mockResolvedValue({ teacherId: 'tch-1' } as any);
    vi.spyOn(db.teacherGradePricing, 'findFirst').mockResolvedValue({ id: 'tgp-1', price: 550 } as any);

    // Override without reason is still rejected with 409
    const resConflict = createMockRes();
    await createStudentAgreement({
      user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1', branchId: 'br-1' },
      body: { studentId: 'stu-1', branchId: 'br-1', centerGroupId: 'grp-1', catalogPrice: 400, resolvePricingConflict: true }
    } as any, resConflict);
    expect(resConflict.statusCode).toBe(409);
    expect(resConflict.body?.error).toBe('PRICING_CONFLICT_REQUIRES_MANAGER_RESOLUTION');
  });

  it('enforces dual-control reversal rules (Manager requests, Accountant approves, no self-approval, positive amount, valid requester)', async () => {
    // Accountant cannot request reversal
    const resAccReq = createMockRes();
    await requestReversal({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      params: { id: 'col-1' },
      body: { reason: 'Duplicate entry' }
    } as any, resAccReq);
    expect(resAccReq.statusCode).toBe(403);
    expect(resAccReq.body?.error).toBe('MANAGER_REVERSAL_REQUEST_ONLY');

    // Negative / zero reversal amount rejected
    vi.spyOn(db.collection, 'findFirst').mockResolvedValue({ id: 'col-1', amountCollected: 500, branchId: 'br-1', studentId: 'stu-1' } as any);
    vi.spyOn(db.financialAdjustment, 'findMany').mockResolvedValue([] as any);
    const resZeroRev = createMockRes();
    await requestReversal({
      user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      params: { id: 'col-1' },
      body: { reason: 'Bad amount', amount: 0 }
    } as any, resZeroRev);
    expect(resZeroRev.statusCode).toBe(400);
    expect(resZeroRev.body?.error).toBe('INVALID_REVERSAL_AMOUNT');

    // Manager cannot approve reversal
    const resPmApprove = createMockRes();
    await reviewReversal({
      user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1', branchId: 'br-1' },
      params: { adjustmentId: 'adj-1' },
      body: { decision: 'APPROVE' }
    } as any, resPmApprove);
    expect(resPmApprove.statusCode).toBe(403);
    expect(resPmApprove.body?.error).toBe('ACCOUNTANT_REVERSAL_APPROVAL_ONLY');

    // Self-approval rejected
    vi.spyOn(db.financialAdjustment, 'findFirst').mockResolvedValueOnce({
      id: 'adj-1',
      branchId: 'br-1',
      preparedById: 'acc-1',
      preparedBy: { id: 'acc-1', role: 'ADMIN', isPrimaryManager: true },
      status: 'PENDING_APPROVAL',
      type: 'REFUND_REQUEST'
    } as any);
    const resSelf = createMockRes();
    await reviewReversal({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      params: { adjustmentId: 'adj-1' },
      body: { decision: 'APPROVE' }
    } as any, resSelf);
    expect(resSelf.statusCode).toBe(403);

    // Non-manager preparedBy rejected
    vi.spyOn(db.financialAdjustment, 'findFirst').mockResolvedValueOnce({
      id: 'adj-2',
      branchId: 'br-1',
      preparedById: 'acc-other',
      preparedBy: { id: 'acc-other', role: 'ACCOUNTANT', isPrimaryManager: false },
      status: 'PENDING_APPROVAL',
      type: 'REFUND_REQUEST'
    } as any);
    const resBadPrep = createMockRes();
    await reviewReversal({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      params: { adjustmentId: 'adj-2' },
      body: { decision: 'APPROVE' }
    } as any, resBadPrep);
    expect(resBadPrep.statusCode).toBe(403);
    expect(resBadPrep.body?.error).toBe('INVALID_REVERSAL_REQUESTER');
  });

  it('blocks Teacher cross-branch expense submission and atomically disburses BANK_ACCOUNT expense with BankTransaction', async () => {
    const resTch = createMockRes();
    await createExpenseVoucher({
      user: { userId: 'tch-1', role: 'TEACHER', institutionId: 'inst-1', branchId: 'br-1' },
      body: { category: 'SUPPLIES', payeeName: 'Shop', amount: 150, description: 'Markers', branchId: 'br-2' }
    } as any, resTch);
    expect(resTch.statusCode).toBe(403);
    expect(resTch.body?.error).toBe('CROSS_BRANCH_ACCESS_DENIED');

    vi.spyOn(db.expenseVoucher, 'findFirst').mockResolvedValue({
      id: 'exp-12345678',
      voucherNumber: 'EXP-202611-1001',
      institutionId: 'inst-1',
      branchId: 'br-1',
      payeeName: 'Utility Co',
      amount: 250,
      paymentSource: 'BANK_ACCOUNT',
      bankAccountId: 'bank-1',
      status: 'APPROVED',
      preparedById: 'tch-1'
    } as any);

    const claimUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const bankDebitUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const bankTxCreate = vi.fn().mockResolvedValue({ id: 'btx-1' });
    const voucherUpdate = vi.fn().mockResolvedValue({
      id: 'exp-12345678',
      voucherNumber: 'EXP-202611-1001',
      status: 'APPLIED',
      paymentSource: 'BANK_ACCOUNT',
      bankAccountId: 'bank-1',
      preparedById: 'tch-1'
    });

    vi.spyOn(db, '$transaction').mockImplementation(async (cb: any) =>
      cb({
        expenseVoucher: { updateMany: claimUpdateMany, update: voucherUpdate },
        bankAccount: {
          findFirst: vi.fn().mockResolvedValue({ id: 'bank-1', institutionId: 'inst-1', branchId: 'br-1', currentBalance: 1000, status: 'ACTIVE' }),
          updateMany: bankDebitUpdateMany
        },
        bankTransaction: { create: bankTxCreate }
      })
    );

    const resDisb = createMockRes();
    await disburseExpenseVoucher({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1', email: 'acc@test.local' },
      params: { id: 'exp-12345678' },
      body: {}
    } as any, resDisb);

    expect(resDisb.statusCode).toBe(200);
    expect(claimUpdateMany).toHaveBeenCalledTimes(1);
    expect(bankDebitUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'bank-1', currentBalance: { gte: 250 } }),
        data: { currentBalance: { decrement: 250 } }
      })
    );
    expect(bankTxCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          bankAccountId: 'bank-1',
          referenceNumber: 'EXP-202611-1001-exp-1234',
          direction: 'DEBIT',
          matchedExpenseId: 'exp-12345678'
        })
      })
    );
    expect(voucherUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ bankAccountId: 'bank-1' })
      })
    );
  });

  it('enforces fail-closed receipt HTML role guard, escapes XSS payloads, blocks path traversal, and scopes restrictions', async () => {
    // Accountant cross-branch restriction query blocked
    const resRestr = createMockRes();
    await getFinancialRestrictionsList({
      user: { userId: 'acc-1', role: 'ACCOUNTANT', institutionId: 'inst-1', branchId: 'br-1' },
      query: { branchId: 'br-2' }
    } as any, resRestr);
    expect(resRestr.statusCode).toBe(403);

    // Receipt HTML escapes XSS & blocks unauthorized role
    vi.spyOn(db.collection, 'findFirst').mockResolvedValue({
      id: 'col-1',
      receiptNumber: 'REC-100',
      branchId: 'br-1',
      collectedAt: new Date(),
      amountCollected: 500,
      status: 'COLLECTED',
      institution: { id: 'inst-1', name: '<script>alert(1)</script>' },
      branch: { id: 'br-1', name: 'Main Branch' },
      student: { id: 'stu-1', name: '<img src=x onerror=alert(2)>', parentId: null },
      cashier: { id: 'acc-1', name: 'Cashier' },
      tenders: [{ tenderType: 'CASH', amount: 500 }],
      allocations: []
    } as any);

    const resUnauth = createMockRes();
    await getReceiptHtml({
      user: { userId: 'tch-1', role: 'TEACHER', institutionId: 'inst-1' },
      params: { id: 'col-1' }
    } as any, resUnauth);
    expect(resUnauth.statusCode).toBe(403);

    const resHtml = createMockRes();
    await getReceiptHtml({
      user: { userId: 'pm-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-1' },
      params: { id: 'col-1' }
    } as any, resHtml);
    expect(resHtml.statusCode).toBe(200);
    expect(String(resHtml.body)).not.toContain('<script>alert(1)</script>');
    expect(String(resHtml.body)).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    // Path traversal blocked
    expect(() => resolveSafeReceiptPath('../../etc/passwd')).toThrow();
    expect(() => resolveSafeReceiptPath('REC\\..\\secret')).toThrow();
    expect(resolveSafeReceiptPath('REC-20261112-12345')).toContain('receipt-REC-20261112-12345.pdf');
  });
});
