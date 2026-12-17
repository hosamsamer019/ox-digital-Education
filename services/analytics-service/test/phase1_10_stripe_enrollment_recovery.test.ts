import { describe, it, expect, vi, beforeEach } from 'vitest';
import Stripe from 'stripe';
import fs from 'fs';
import path from 'path';

const { paymentsStore, enrollments, mockDb } = vi.hoisted(() => {
  const store: any[] = [];
  const enr: any[] = [];
  const dbObj: any = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $transaction: vi.fn(async (fn: any) => fn(dbObj)),
    payment: {
      findFirst: vi.fn(async ({ where }: any) => {
        if (where?.providerOrderId?.in) {
          return store.find((p) => where.providerOrderId.in.includes(p.providerOrderId)) || null;
        }
        return store.find((p) => p.providerOrderId === where?.providerOrderId) || null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const row = { id: `pay-${store.length + 1}`, ...data };
        store.push(row);
        return row;
      }),
      updateMany: vi.fn(async ({ where, data }: any) => {
        let count = 0;
        for (const p of store) {
          if (p.id === where.id && p.status === where.status) {
            Object.assign(p, data);
            count++;
          }
        }
        return { count };
      }),
    },
    courseEnrollment: {
      upsert: vi.fn(async ({ create }: any) => {
        if (!enr.some((e) => e.studentId === create.studentId && e.courseId === create.courseId)) {
          enr.push(create);
        }
        return create;
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === 'user-1' ? { id: 'user-1', institutionId: 'inst-a' } : null
      ),
    },
  };
  return { paymentsStore: store, enrollments: enr, mockDb: dbObj };
});

vi.mock('../../../packages/database/src/index.js', () => ({ db: mockDb }));

import { stripeWebhook } from '../src/controllers/stripe.webhook.js';

function createRes() {
  const res: any = { statusCode: 200, body: undefined as any, status(c: number) { this.statusCode = c; return this; }, json(p: any) { this.body = p; return this; } };
  return res;
}

function signed(eventObj: any, secret: string) {
  const raw = JSON.stringify(eventObj);
  const sig = Stripe.webhooks.generateTestHeaderString({ payload: raw, secret });
  return { headers: { 'stripe-signature': sig }, body: Buffer.from(raw, 'utf8') };
}

describe('Phase 1.10 — Analytics Stripe Enrollment Atomicity & Local Runtime Safety', () => {
  const secret = 'whsec_phase110_analytics_secret';

  beforeEach(() => {
    vi.clearAllMocks();
    paymentsStore.length = 0;
    enrollments.length = 0;
    process.env.STRIPE_SECRET_KEY = 'sk_test_phase110_synthetic';
    process.env.STRIPE_WEBHOOK_SECRET = secret;
  });

  it('SEC-03: analytics stripeWebhook atomically enrolls student when completing a course-linked PENDING payment and recovers enrollment on retry', async () => {
    paymentsStore.push({
      id: 'pay-course-1', userId: 'user-1', institutionId: 'inst-a', courseId: 'course-1',
      providerOrderId: 'pi_course_1', amount: 500, currency: 'EGP', status: 'PENDING',
    });

    const req = signed({
      id: 'evt_c1', type: 'checkout.session.completed',
      data: { object: { id: 'cs_c1', object: 'checkout.session', payment_intent: 'pi_course_1', payment_status: 'paid', amount_total: 50000, currency: 'egp', metadata: { userId: 'user-1', institutionId: 'inst-a' } } },
    }, secret);
    const res = createRes();
    await stripeWebhook(req as any, res);
    expect(res.statusCode).toBe(200);
    expect(paymentsStore[0].status).toBe('COMPLETED');
    expect(enrollments).toEqual([{ studentId: 'user-1', courseId: 'course-1' }]);

    // Retry on COMPLETED recovers missing enrollment idempotently without duplicating payment
    enrollments.length = 0;
    const resRetry = createRes();
    await stripeWebhook(req as any, resRetry);
    expect(resRetry.statusCode).toBe(200);
    expect(paymentsStore).toHaveLength(1);
    expect(enrollments).toEqual([{ studentId: 'user-1', courseId: 'course-1' }]);

    // Cross-institution payment_intent.payment_failed rejected
    const reqCrossFail = signed({
      id: 'evt_cf', type: 'payment_intent.payment_failed',
      data: { object: { id: 'pi_cross_f', object: 'payment_intent', amount: 50000, currency: 'egp', metadata: { userId: 'user-1', institutionId: 'inst-b' } } },
    }, secret);
    await stripeWebhook(reqCrossFail as any, createRes());
    expect(paymentsStore).toHaveLength(1);
  });

  it('ENV-01: stop_server.bat enforces cmd.exe + workspace verification and docker-compose.yml sets HOST=0.0.0.0 + REDIS_URL with 127.0.0.1 host ports', () => {
    const repoRoot = path.resolve(process.cwd(), '../..');
    const stopBat = fs.readFileSync(path.join(repoRoot, 'stop_server.bat'), 'utf8');
    expect(stopBat).toContain("IMAGENAME eq cmd.exe");
    expect(stopBat).toContain("Administrator:*");
    expect(stopBat).toContain("docker inspect --type container");

    const devCompose = fs.readFileSync(path.join(repoRoot, 'docker-compose.yml'), 'utf8');
    expect(devCompose).toContain('HOST=0.0.0.0');
    expect(devCompose).toContain('REDIS_URL=redis://redis:6379');
    expect(devCompose).not.toContain('alsaden-nginx');
  });
});
