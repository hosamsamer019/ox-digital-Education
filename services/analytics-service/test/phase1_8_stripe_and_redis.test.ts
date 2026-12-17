import { describe, it, expect, vi, beforeEach } from 'vitest';
import Stripe from 'stripe';
import jwt from 'jsonwebtoken';

const { paymentsStore, mockDb, mockIsSessionRevokedForUser } = vi.hoisted(() => {
  const store: any[] = [];
  const dbObj: any = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    $transaction: vi.fn(async (fn: any) => fn(dbObj)),
    payment: {
      findFirst: vi.fn(async ({ where }: any) => {
        await new Promise((r) => setTimeout(r, 10));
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
    user: {
      findUnique: vi.fn(async ({ where }: any) =>
        where?.id === 'user-1' ? { id: 'user-1', institutionId: 'inst-a' } : null
      ),
    },
  };
  return { paymentsStore: store, mockDb: dbObj, mockIsSessionRevokedForUser: vi.fn() };
});

vi.mock('../../../packages/database/src/index.js', () => ({ db: mockDb }));
vi.mock('@shared/utils', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    isSessionRevokedForUser: (...args: any[]) => mockIsSessionRevokedForUser(...args),
  };
});

import { stripeWebhook, resolveStripeCanonicalIds } from '../src/controllers/stripe.webhook.js';
import { verifyToken } from '../src/middlewares/auth.middleware.js';

function createRes() {
  const res: any = { statusCode: 200, body: undefined as any, status(c: number) { this.statusCode = c; return this; }, json(p: any) { this.body = p; return this; } };
  return res;
}

function signedEvent(eventObj: any, secret: string) {
  const raw = JSON.stringify(eventObj);
  const sig = Stripe.webhooks.generateTestHeaderString({ payload: raw, secret });
  return { headers: { 'stripe-signature': sig }, body: Buffer.from(raw, 'utf8') };
}

describe('Phase 1.8 — Analytics Stripe Canonical ID Normalization & Redis Fail-Closed', () => {
  const secret = 'whsec_phase18_test_secret_value';

  beforeEach(() => {
    vi.clearAllMocks();
    paymentsStore.length = 0;
    process.env.STRIPE_SECRET_KEY = 'sk_test_phase18_synthetic';
    process.env.STRIPE_WEBHOOK_SECRET = secret;
    process.env.JWT_SECRET = 'phase18-analytics-jwt-secret-key-at-least-32';
    mockIsSessionRevokedForUser.mockResolvedValue(false);
  });

  it('SEC-03: resolves checkout.session.completed (cs_1 + pi_1) and payment_intent.payment_failed (pi_1) to the same canonical ID and prevents duplicate/downgrade', async () => {
    const resolvedSession = resolveStripeCanonicalIds({ id: 'cs_1', object: 'checkout.session', payment_intent: 'pi_1' });
    const resolvedIntent = resolveStripeCanonicalIds({ id: 'pi_1', object: 'payment_intent' });
    expect(resolvedSession.canonicalOrderId).toBe('pi_1');
    expect(resolvedIntent.canonicalOrderId).toBe('pi_1');
    expect(resolvedSession.lookupIds).toEqual(['pi_1', 'cs_1']);

    // 1. Paid checkout.session.completed arrives -> creates COMPLETED row keyed by pi_1
    const reqPaid = signedEvent({
      id: 'evt_paid_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_1', object: 'checkout.session', payment_intent: 'pi_1', payment_status: 'paid', amount_total: 50000, currency: 'egp', metadata: { userId: 'user-1', institutionId: 'inst-a' } } },
    }, secret);
    const resPaid = createRes();
    await stripeWebhook(reqPaid as any, resPaid);
    expect(resPaid.statusCode).toBe(200);
    expect(paymentsStore).toHaveLength(1);
    expect(paymentsStore[0].providerOrderId).toBe('pi_1');
    expect(paymentsStore[0].status).toBe('COMPLETED');

    // 2. Late payment_intent.payment_failed for pi_1 arrives -> MUST NOT create a second FAILED row or downgrade COMPLETED!
    const reqFail = signedEvent({
      id: 'evt_fail_1',
      type: 'payment_intent.payment_failed',
      data: { object: { id: 'pi_1', object: 'payment_intent', amount: 50000, currency: 'egp', metadata: { userId: 'user-1' } } },
    }, secret);
    const resFail = createRes();
    await stripeWebhook(reqFail as any, resFail);
    expect(resFail.statusCode).toBe(200);
    expect(paymentsStore).toHaveLength(1);
    expect(paymentsStore[0].status).toBe('COMPLETED');
  });

  it('SEC-03: rejects cross-institution metadata.institutionId on checkout.session.completed and rejects overpayment on PENDING payment', async () => {
    // Cross-institution metadata mismatch -> no payment created
    const reqCross = signedEvent({
      id: 'evt_cross_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_cross', object: 'checkout.session', payment_intent: 'pi_cross', payment_status: 'paid', amount_total: 50000, currency: 'egp', metadata: { userId: 'user-1', institutionId: 'inst-b' } } },
    }, secret);
    const resCross = createRes();
    await stripeWebhook(reqCross as any, resCross);
    expect(resCross.statusCode).toBe(200);
    expect(paymentsStore).toHaveLength(0);

    // Existing PENDING payment for 500 EGP receives 600 EGP overpayment -> marked FAILED, not COMPLETED
    paymentsStore.push({ id: 'pay-pending', userId: 'user-1', institutionId: 'inst-a', providerOrderId: 'pi_over', amount: 500, currency: 'EGP', status: 'PENDING' });
    const reqOver = signedEvent({
      id: 'evt_over_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_over', object: 'checkout.session', payment_intent: 'pi_over', payment_status: 'paid', amount_total: 60000, currency: 'egp', metadata: { userId: 'user-1' } } },
    }, secret);
    const resOver = createRes();
    await stripeWebhook(reqOver as any, resOver);
    expect(resOver.statusCode).toBe(200);
    expect(paymentsStore[0].status).toBe('FAILED');
  });

  it('SEC-10: analytics verifyToken fails closed with 503 when Redis revocation store is unavailable', async () => {
    const token = jwt.sign({ userId: 'user-1', role: 'ADMIN', isPrimaryManager: true, institutionId: 'inst-a' }, process.env.JWT_SECRET!);
    mockIsSessionRevokedForUser.mockRejectedValueOnce(Object.assign(new Error('redis down'), { code: 'SESSION_STORE_UNAVAILABLE' }));
    const res = createRes();
    const next = vi.fn();
    await verifyToken({ headers: { authorization: `Bearer ${token}` } } as any, res, next);
    expect(res.statusCode).toBe(503);
    expect(res.body.code).toBe('SESSION_STORE_UNAVAILABLE');
    expect(next).not.toHaveBeenCalled();
  });
});
