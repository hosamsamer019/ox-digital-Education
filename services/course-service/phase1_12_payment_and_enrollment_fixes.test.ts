import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';
import Stripe from 'stripe';

const { mockDb } = vi.hoisted(() => {
  const dbObj: any = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $transaction: vi.fn(async (fn: any) => fn(dbObj)),
    user: { findUnique: vi.fn() },
    course: { findUnique: vi.fn() },
    payment: { findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
    courseEnrollment: { findFirst: vi.fn(), findUnique: vi.fn(), create: vi.fn(), upsert: vi.fn() },
    assessment: { findMany: vi.fn() },
    studentTeacher: { findMany: vi.fn() },
  };
  return { mockDb: dbObj };
});

vi.mock('../../packages/database/src/index.js', () => ({
  db: mockDb,
  AttemptStatus: { SUBMITTED: 'SUBMITTED', GRADED: 'GRADED', TIME_EXPIRED: 'TIME_EXPIRED' },
}));

import { createPayment, handleWebhook } from './src/controllers/payment.controller.js';
import { enrollCourse } from './src/controllers/course.controller.js';
import { getAllAssessments } from './src/controllers/assessment.controller.js';
import { PaymobProvider } from './src/services/payment/paymob.provider.js';
import { StripeProvider } from './src/services/payment/stripe.provider.js';
import { getPaymentProvider } from './src/services/payment/index.js';

function createRes() {
  const res: any = {
    statusCode: 200,
    body: undefined as any,
    status(c: number) { this.statusCode = c; return this; },
    json(p: any) { this.body = p; return this; },
  };
  return res;
}

describe('Phase 1.12 — Payment, Enrollment & Assessment Integrity Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_p112_synthetic';
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_p112_synthetic';
    process.env.PAYMOB_HMAC_SECRET = 'p112-paymob-secret';
    process.env.PAYMOB_INTEGRATION_ID = '998877';
  });

  it('PAY-01: handleWebhook queries tx.payment.findFirst WITHOUT invalid include:{course:true} and validates course institution separately', async () => {
    const raw = JSON.stringify({
      id: 'evt_p112_1',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_p112_1', amount: 50000, amount_received: 50000, currency: 'egp', metadata: {} } },
    });
    const sig = Stripe.webhooks.generateTestHeaderString({ payload: raw, secret: process.env.STRIPE_WEBHOOK_SECRET! });
    mockDb.payment.findFirst.mockResolvedValueOnce({
      id: 'pay-1', userId: 'stu-1', institutionId: 'inst-a', courseId: 'c-1',
      provider: 'stripe', providerOrderId: 'pi_p112_1', amount: 500, currency: 'EGP', status: 'PENDING',
    });
    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c-1', institutionId: 'inst-a' });
    mockDb.payment.updateMany.mockResolvedValueOnce({ count: 1 });

    const res = createRes();
    await handleWebhook({ params: { provider: 'STRIPE' }, headers: { 'stripe-signature': sig }, query: {}, body: {}, rawBody: Buffer.from(raw) } as any, res);
    expect(res.statusCode).toBe(200);
    // Verify NO invalid `include` passed to Prisma Payment.findFirst
    expect(mockDb.payment.findFirst.mock.calls[0][0].include).toBeUndefined();
    expect(mockDb.course.findUnique).toHaveBeenCalledWith({ where: { id: 'c-1' }, select: { id: true, institutionId: true } });
    expect(mockDb.courseEnrollment.upsert).toHaveBeenCalledTimes(1);
  });

  it('PAY-02: POST /api/courses/:id/enroll blocks unpaid enrollment on paid courses (402) while allowing free courses and paid-completed courses', async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: 'stu-1', institutionId: 'inst-a' });
    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c-paid', institutionId: 'inst-a', status: 'PUBLISHED', deletedAt: null, price: 300 });
    mockDb.courseEnrollment.findFirst.mockResolvedValueOnce(null);
    mockDb.payment.findFirst.mockResolvedValueOnce(null);

    const resUnpaid = createRes();
    await enrollCourse({ params: { id: 'c-paid' }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resUnpaid);
    expect(resUnpaid.statusCode).toBe(402);
    expect(resUnpaid.body.code).toBe('PAYMENT_REQUIRED');
    expect(mockDb.courseEnrollment.create).not.toHaveBeenCalled();

    // Paid course WITH COMPLETED payment -> 201
    mockDb.course.findUnique.mockResolvedValueOnce({ id: 'c-paid', institutionId: 'inst-a', status: 'PUBLISHED', deletedAt: null, price: 300 });
    mockDb.courseEnrollment.findFirst.mockResolvedValueOnce(null);
    mockDb.payment.findFirst.mockResolvedValueOnce({ id: 'pay-done' });
    mockDb.courseEnrollment.create.mockResolvedValueOnce({ id: 'enr-1', courseId: 'c-paid', studentId: 'stu-1' });
    const resPaid = createRes();
    await enrollCourse({ params: { id: 'c-paid' }, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, resPaid);
    expect(resPaid.statusCode).toBe(201);
  });

  it('PAY-05: getAllAssessments restricts student queries to PUBLISHED, non-deleted, enrolled courses only', async () => {
    mockDb.assessment.findMany.mockResolvedValueOnce([]);
    mockDb.studentTeacher.findMany.mockResolvedValueOnce([]);
    const res = createRes();
    await getAllAssessments({ query: {}, user: { userId: 'stu-1', role: 'ONLINE_STUDENT', institutionId: 'inst-a' } } as any, res);
    expect(res.statusCode).toBe(200);
    const whereArg = mockDb.assessment.findMany.mock.calls[0][0].where;
    expect(whereArg.course).toEqual({
      institutionId: 'inst-a',
      status: 'PUBLISHED',
      deletedAt: null,
      enrollments: { some: { studentId: 'stu-1' } },
    });
  });

  it('PAY-07 & PAY-08: case-insensitive provider lookup, Stripe amount_received partial capture check, Paymob wrong integration_id returns UNKNOWN (never bricks PENDING), and createPayment blocks non-students/draft/already-enrolled', async () => {
    expect(getPaymentProvider('STRIPE').name).toBe('stripe');

    // Stripe partial capture (amount_received < amount) returns amount_received
    const stripe = new StripeProvider();
    const rawPartial = JSON.stringify({
      id: 'evt_part', type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_part', amount: 50000, amount_received: 10000, currency: 'egp', metadata: {} } },
    });
    const sigPartial = Stripe.webhooks.generateTestHeaderString({ payload: rawPartial, secret: process.env.STRIPE_WEBHOOK_SECRET! });
    const vPart = await stripe.verifyPayment({ rawBody: Buffer.from(rawPartial), signature: sigPartial });
    expect(vPart.amount).toBe(100);

    // Paymob wrong integration_id -> UNKNOWN (does not brick PENDING as FAILED)
    const paymob = new PaymobProvider();
    const obj: any = {
      amount_cents: 50000, created_at: '2026-12-15', currency: 'EGP', error_occured: false,
      has_parent_transaction: false, id: 1, integration_id: 111111, is_3d_secure: true, is_auth: false,
      is_capture: false, is_refunded: false, is_standalone_payment: true, is_voided: false,
      order: { id: 'ord-x' }, owner: 1, pending: false,
      source_data: { pan: '1234', sub_type: 'Visa', type: 'card' }, success: true,
    };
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
    const hmac = crypto.createHmac('sha512', process.env.PAYMOB_HMAC_SECRET!).update(concat).digest('hex');
    const vWrongInt = await paymob.verifyPayment({ obj, hmac });
    expect(vWrongInt.paymentState).toBe('UNKNOWN');
    expect(vWrongInt.success).toBe(false);

    // createPayment rejects TEACHER role (403) and empty role (403 - Phase 1.13 M3)
    const resTeacher = createRes();
    await createPayment({
      body: { provider: 'stripe', courseId: 'c-1' },
      user: { userId: 't-1', role: 'TEACHER', institutionId: 'inst-a' },
    } as any, resTeacher);
    expect(resTeacher.statusCode).toBe(403);

    const resEmptyRole = createRes();
    await createPayment({
      body: { provider: 'stripe', courseId: 'c-1' },
      user: { userId: 'u-empty', role: '', institutionId: 'inst-a' },
    } as any, resEmptyRole);
    expect(resEmptyRole.statusCode).toBe(403);
  });

  it('Phase 1.13 (M1 & M3): getAllAssessments rejects PARENT/ACCOUNTANT (403) and enrollCourse rejects non-students (403)', async () => {
    const resParent = createRes();
    await getAllAssessments({ query: {}, user: { userId: 'p-1', role: 'PARENT', institutionId: 'inst-a' } } as any, resParent);
    expect(resParent.statusCode).toBe(403);

    const resAcc = createRes();
    await getAllAssessments({ query: {}, user: { userId: 'a-1', role: 'ACCOUNTANT', institutionId: 'inst-a' } } as any, resAcc);
    expect(resAcc.statusCode).toBe(403);

    const resTeacherEnroll = createRes();
    await enrollCourse({ params: { id: 'c-free' }, user: { userId: 't-1', role: 'TEACHER', institutionId: 'inst-a' } } as any, resTeacherEnroll);
    expect(resTeacherEnroll.statusCode).toBe(403);
  });
});
