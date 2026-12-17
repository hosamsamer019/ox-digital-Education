import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';
import Stripe from 'stripe';

const { mockDb } = vi.hoisted(() => {
  const dbObj: any = {
    assessment: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    assessmentAttempt: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    externalExamAttempt: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    course: { findUnique: vi.fn() },
    lesson: { findUnique: vi.fn() },
    studentTeacher: { findMany: vi.fn() },
    courseEnrollment: { findUnique: vi.fn(), upsert: vi.fn() },
    payment: { findFirst: vi.fn(), updateMany: vi.fn() },
    $executeRaw: vi.fn().mockResolvedValue(1),
    $transaction: vi.fn(async (fn: any) => fn(dbObj)),
  };
  return { mockDb: dbObj };
});

vi.mock('../../packages/database/src/index.js', () => ({
  db: mockDb,
  AttemptStatus: { SUBMITTED: 'SUBMITTED', GRADED: 'GRADED', TIME_EXPIRED: 'TIME_EXPIRED' },
}));

import {
  submitAssessment,
  startAssessment,
  createAssessment,
  getAllAssessments,
  getAssessment,
} from './src/controllers/assessment.controller.js';
import { handleWebhook } from './src/controllers/payment.controller.js';
import { PaymobProvider } from './src/services/payment/paymob.provider.js';
import { FawryProvider } from './src/services/payment/fawry.provider.js';
import { StripeProvider } from './src/services/payment/stripe.provider.js';
import { getActiveBackend, resetStorageAdapterForTesting } from './src/services/storage.adapter.js';

function createRes() {
  const res: any = { statusCode: 200, body: undefined as any, status(c: number) { this.statusCode = c; return this; }, json(p: any) { this.body = p; return this; } };
  return res;
}

function signPaymob(obj: any, secret: string) {
  const fields = [
    'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction',
    'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded',
    'is_standalone_payment', 'is_voided', 'order', 'owner', 'pending',
    'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
  ];
  const concat = fields.map((f) => {
    let val = obj;
    for (const k of f.split('.')) val = val?.[k];
    if (f === 'order' && val && typeof val === 'object') val = val.id;
    return String(val ?? '');
  }).join('');
  return crypto.createHmac('sha512', secret).update(concat).digest('hex');
}

describe('Phase 1.10 — Assessment Expiry/Lesson/Projection & Payment State Machine Closure', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.PAYMOB_HMAC_SECRET = 'phase110-paymob-secret';
    process.env.PAYMOB_INTEGRATION_ID = '554433';
    process.env.FAWRY_MERCHANT_CODE = 'FAWRY_MERCH';
    process.env.FAWRY_SECURITY_KEY = 'phase110-fawry-sec-key';
    process.env.STRIPE_SECRET_KEY = 'sk_test_phase110_synthetic';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_phase110_synthetic';
  });

  it('SEC-02: submitAssessment rejects expired attempt (403 ASSESSMENT_EXPIRED) without grading late answers, and blocks concurrent double-submit', async () => {
    const pastExpiry = new Date(Date.now() - 60_000);
    mockDb.assessmentAttempt.findUnique.mockResolvedValueOnce({
      id: 'att-exp', status: 'IN_PROGRESS', expiresAt: pastExpiry, answers: [],
      assessment: {
        id: 'as-1', closeAt: null, questions: [{ id: 'q1', correctAnswer: '4', points: 10 }],
        course: { institutionId: 'inst-a' },
      },
    });
    mockDb.assessmentAttempt.updateMany.mockResolvedValueOnce({ count: 1 });
    const resExp = createRes();
    await submitAssessment({
      params: { id: 'as-1' },
      body: { answers: [{ questionId: 'q1', answer: '4' }] },
      user: { userId: 's-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' },
    } as any, resExp);
    expect(resExp.statusCode).toBe(403);
    expect(resExp.body.code).toBe('ASSESSMENT_EXPIRED');
    // Marked TIME_EXPIRED without saving late score
    expect(mockDb.assessmentAttempt.updateMany.mock.calls[0][0].data.status).toBe('TIME_EXPIRED');
    expect(mockDb.assessmentAttempt.updateMany.mock.calls[0][0].data.score).toBeUndefined();

    // Concurrent on-time submissions: only first wins atomic updateMany (count: 1 vs count: 0 -> 403)
    const futureExpiry = new Date(Date.now() + 600_000);
    let claimed = false;
    mockDb.assessmentAttempt.findUnique.mockResolvedValue({
      id: 'att-live', status: 'IN_PROGRESS', expiresAt: futureExpiry, answers: [],
      assessment: { id: 'as-1', closeAt: null, questions: [{ id: 'q1', correctAnswer: '4', points: 10 }], course: { institutionId: 'inst-a' } },
    });
    mockDb.assessmentAttempt.updateMany.mockImplementation(async () => {
      if (claimed) return { count: 0 };
      claimed = true;
      return { count: 1 };
    });
    const r1 = createRes();
    const r2 = createRes();
    await Promise.all([
      submitAssessment({ params: { id: 'as-1' }, body: { answers: [{ questionId: 'q1', answer: '4' }] }, user: { userId: 's-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, r1),
      submitAssessment({ params: { id: 'as-1' }, body: { answers: [{ questionId: 'q1', answer: '4' }] }, user: { userId: 's-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, r2),
    ]);
    expect([r1.statusCode, r2.statusCode].sort()).toEqual([200, 403]);
    // Adversarial fix: winning 200 response MUST NOT leak unsanitized `assessment` object
    const winner = r1.statusCode === 200 ? r1 : r2;
    expect(winner.body.assessment).toBeUndefined();
  });

  it('SEC-02: startAssessment denies cross-institution BEFORE checking course publication; createAssessment validates lessonId; students never see examAccessCode/allowedIps', async () => {
    // Unpublished cross-institution course MUST return CROSS_INSTITUTION_DENIED (not COURSE_ARCHIVED_OR_NOT_PUBLISHED)
    mockDb.assessment.findUnique.mockResolvedValueOnce({
      id: 'as-b', courseId: 'c-b',
      course: { id: 'c-b', institutionId: 'inst-b', status: 'DRAFT', deletedAt: null },
      teacher: { institutionId: 'inst-b' },
    });
    const resStart = createRes();
    await startAssessment({ params: { id: 'as-b' }, user: { userId: 's-a', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resStart);
    expect(resStart.statusCode).toBe(403);
    expect(resStart.body.code).toBe('CROSS_INSTITUTION_DENIED');

    // createAssessment rejects lessonId belonging to a different course/institution
    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c-a', institutionId: 'inst-a', teacherId: 't-a' });
    mockDb.lesson.findUnique.mockResolvedValueOnce({ id: 'les-other', courseId: 'c-b', course: { institutionId: 'inst-b' } });
    const resCreate = createRes();
    await createAssessment({
      body: { title: 'Quiz', type: 'EXAM', courseId: 'c-a', lessonId: 'les-other', questions: [] },
      user: { userId: 't-a', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resCreate);
    expect(resCreate.statusCode).toBe(403);
    expect(mockDb.assessment.create).not.toHaveBeenCalled();

    // Student listing & detail responses strip examAccessCode, allowedIps, and answer keys
    mockDb.assessment.findMany.mockResolvedValueOnce([{
      id: 'as-a', teacherId: 't-a', examAccessCode: 'SECRET-CODE', allowedIps: '1.2.3.4',
      questions: [{ id: 'q1', text: '1+1', correctAnswer: '2' }],
    }]);
    mockDb.studentTeacher.findMany.mockResolvedValueOnce([{ teacherId: 't-a', status: 'ACTIVE', accessStatus: 'ACTIVE', exceptionActiveUntil: null }]);
    const resList = createRes();
    await getAllAssessments({ query: {}, user: { userId: 's-a', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resList);
    expect(resList.statusCode).toBe(200);
    expect(resList.body.data[0].examAccessCode).toBeUndefined();
    expect(resList.body.data[0].allowedIps).toBeUndefined();
    expect(resList.body.data[0].questions[0].correctAnswer).toBeUndefined();

    mockDb.assessment.findUnique.mockResolvedValueOnce({
      id: 'as-a', teacherId: 't-a', courseId: 'c-a', examAccessCode: 'SECRET-CODE', allowedIps: '1.2.3.4',
      course: { id: 'c-a', institutionId: 'inst-a', teacherId: 't-a' },
      teacher: { institutionId: 'inst-a' },
      questions: [{ id: 'q1', text: '1+1', correctAnswer: '2' }],
    });
    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c-a', institutionId: 'inst-a', price: 100 });
    mockDb.courseEnrollment.findUnique.mockResolvedValueOnce({ id: 'enr-1' });
    const resDet = createRes();
    await getAssessment({ params: { id: 'as-a' }, user: { userId: 's-a', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resDet);
    expect(resDet.statusCode).toBe(200);
    expect(resDet.body.examAccessCode).toBeUndefined();
    expect(resDet.body.allowedIps).toBeUndefined();
  });

  it('SEC-03: Paymob pending/is_auth and Fawry UNPAID stay PENDING (never brick FAILED); missing PAYMOB_INTEGRATION_ID fails closed (503); Stripe retry recovers enrollment', async () => {
    const paymob = new PaymobProvider();
    const baseObj = {
      amount_cents: 50000, created_at: '2026-12-15T12:00:00Z', currency: 'EGP', error_occured: false,
      has_parent_transaction: false, id: 101, integration_id: 554433, is_3d_secure: true, is_auth: false,
      is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false,
      order: { id: 'ord-p1' }, owner: 1, pending: true,
      source_data: { pan: '1234', sub_type: 'Visa', type: 'card' }, success: false,
    };

    // Paymob pending: true -> paymentState: PENDING, handleWebhook does NOT mark FAILED!
    const sigPending = signPaymob(baseObj, process.env.PAYMOB_HMAC_SECRET!);
    const resPend = createRes();
    await handleWebhook({ params: { provider: 'paymob' }, body: { obj: baseObj, hmac: sigPending }, query: {}, headers: {} } as any, resPend);
    expect(resPend.statusCode).toBe(200);
    expect(resPend.body.state).toBe('PENDING');
    expect(mockDb.payment.updateMany).not.toHaveBeenCalled();

    // Paymob uncaptured is_auth -> paymentState: AUTHORIZED, NOT PAID, NOT FAILED
    const authObj = { ...baseObj, pending: false, success: true, is_auth: true, is_capture: false, is_standalone_payment: false };
    const sigAuth = signPaymob(authObj, process.env.PAYMOB_HMAC_SECRET!);
    const vAuth = await paymob.verifyPayment({ obj: authObj, hmac: sigAuth });
    expect(vAuth.success).toBe(false);
    expect(vAuth.paymentState).toBe('AUTHORIZED');

    // Missing PAYMOB_INTEGRATION_ID -> fails closed with MISSING_PROVIDER_SECRET (503)
    const savedIntId = process.env.PAYMOB_INTEGRATION_ID;
    delete process.env.PAYMOB_INTEGRATION_ID;
    await expect(paymob.verifyPayment({ obj: baseObj, hmac: sigPending })).rejects.toThrow('PAYMOB_INTEGRATION_ID');
    process.env.PAYMOB_INTEGRATION_ID = savedIntId;

    // Fawry UNPAID stays PENDING (never bricks as FAILED); paymentAmount mismatch fails
    const fawry = new FawryProvider();
    const fawryUnpaidSig = crypto.createHash('sha256').update(`FAWRY_MERCHmref1fref1500UNPAID${process.env.FAWRY_SECURITY_KEY}`).digest('hex');
    const vFawryPend = await fawry.verifyPayment({
      merchantRefNumber: 'mref1', fawryRefNumber: 'fref1', orderAmount: 500, orderStatus: 'UNPAID', currency: 'EGP', messageSignature: fawryUnpaidSig,
    });
    expect(vFawryPend.signatureValid).toBe(true);
    expect(vFawryPend.success).toBe(false);
    expect(vFawryPend.paymentState).toBe('PENDING');

    const fawryPaidSig = crypto.createHash('sha256').update(`FAWRY_MERCHmref1fref1500PAID${process.env.FAWRY_SECURITY_KEY}`).digest('hex');
    const vFawryMismatch = await fawry.verifyPayment({
      merchantRefNumber: 'mref1', fawryRefNumber: 'fref1', orderAmount: 500, paymentAmount: 250, orderStatus: 'PAID', currency: 'EGP', messageSignature: fawryPaidSig,
    });
    expect(vFawryMismatch.success).toBe(false);

    // Stripe unpaid checkout.session.completed -> paymentState: PENDING
    const stripeProvider = new StripeProvider();
    const rawUnpaid = JSON.stringify({
      id: 'evt_unpaid', type: 'checkout.session.completed',
      data: { object: { id: 'cs_u1', payment_intent: 'pi_u1', payment_status: 'unpaid', amount_total: 50000, currency: 'egp' } },
    });
    const stripeSig = Stripe.webhooks.generateTestHeaderString({ payload: rawUnpaid, secret: process.env.STRIPE_WEBHOOK_SECRET! });
    const vUnpaid = await stripeProvider.verifyPayment({ rawBody: Buffer.from(rawUnpaid), signature: stripeSig });
    expect(vUnpaid.paymentState).toBe('PENDING');
    expect(vUnpaid.success).toBe(false);

    // Retry recovery: already COMPLETED payment retries webhook -> recovers missing CourseEnrollment without re-updating Payment!
    const rawPaid = JSON.stringify({
      id: 'evt_paid_retry', type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_rec_1', amount: 50000, currency: 'egp', metadata: {} } },
    });
    const sigPaid = Stripe.webhooks.generateTestHeaderString({ payload: rawPaid, secret: process.env.STRIPE_WEBHOOK_SECRET! });
    mockDb.payment.findFirst.mockResolvedValueOnce({
      id: 'pay-rec', userId: 's-1', institutionId: 'inst-a', courseId: 'c-1',
      provider: 'stripe', providerOrderId: 'pi_rec_1', amount: 500, currency: 'EGP', status: 'COMPLETED',
      course: { institutionId: 'inst-a' },
    });
    const resRec = createRes();
    await handleWebhook({
      params: { provider: 'stripe' }, headers: { 'stripe-signature': sigPaid }, query: {},
      body: {}, rawBody: Buffer.from(rawPaid),
    } as any, resRec);
    expect(resRec.statusCode).toBe(200);
    expect(mockDb.payment.updateMany).not.toHaveBeenCalled();
    expect(mockDb.courseEnrollment.upsert).toHaveBeenCalledTimes(1);

    // Lazy storage adapter initialization works cleanly
    resetStorageAdapterForTesting();
    expect(getActiveBackend()).toBe('local');
  });
});
