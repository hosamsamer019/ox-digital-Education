import { describe, it, expect, vi, beforeEach } from 'vitest';
import Stripe from 'stripe';

const { paymentsStore, mockDb } = vi.hoisted(() => {
  const store: any[] = [];
  const tx = {
    $executeRaw: vi.fn().mockResolvedValue(1),
    payment: {
      findFirst: vi.fn(async ({ where }: any) => {
        // Simulate slight async DB latency to prove serialization lock prevents concurrent double-insert
        await new Promise((r) => setTimeout(r, 15));
        return store.find((p) => p.providerOrderId === where.providerOrderId) || null;
      }),
      create: vi.fn(async ({ data }: any) => {
        const rec = { id: `pay-${store.length + 1}`, ...data };
        store.push(rec);
        return rec;
      }),
    },
    user: {
      findUnique: vi.fn(async ({ where }: any) =>
        where.id === 'u-valid' ? { id: 'u-valid', institutionId: 'inst-A' } : null
      ),
    },
  };
  return {
    paymentsStore: store,
    mockDb: {
      $transaction: vi.fn(async (fn: any) => fn(tx)),
      payment: tx.payment,
      user: tx.user,
    },
  };
});

vi.mock('../../../packages/database/src/index.js', () => ({ db: mockDb }));

import { stripeWebhook } from '../src/controllers/stripe.webhook.js';

function makeRes() {
  const res: any = { statusCode: 200, body: undefined };
  res.status = vi.fn((code: number) => { res.statusCode = code; return res; });
  res.json = vi.fn((payload: any) => { res.body = payload; return res; });
  return res;
}

function makeSignedStripeReq(eventObj: any, secret: string) {
  const payloadStr = JSON.stringify(eventObj);
  const sig = Stripe.webhooks.generateTestHeaderString({ payload: payloadStr, secret });
  return {
    headers: { 'stripe-signature': sig },
    body: Buffer.from(payloadStr, 'utf8'),
  } as any;
}

describe('Phase 1.6 Finding B (SEC-03): Stripe Webhook Signature, Concurrency & Idempotency', () => {
  const webhookSecret = 'whsec_phase16_synthetic_test_secret';

  beforeEach(() => {
    paymentsStore.length = 0;
    vi.clearAllMocks();
    process.env.STRIPE_SECRET_KEY = 'sk_test_phase16_synthetic_key';
    process.env.STRIPE_WEBHOOK_SECRET = webhookSecret;
  });

  it('accepts valid signed paid checkout.session.completed and rejects invalid signature (400)', async () => {
    const validEvent = {
      id: 'evt_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_paid_1', payment_status: 'paid', amount_total: 25000, metadata: { userId: 'u-valid' } } },
    };
    const resOk = makeRes();
    await stripeWebhook(makeSignedStripeReq(validEvent, webhookSecret), resOk);
    expect(resOk.statusCode).toBe(200);
    expect(paymentsStore.length).toBe(1);
    expect(paymentsStore[0]).toMatchObject({ providerOrderId: 'cs_paid_1', status: 'COMPLETED', amount: 250, institutionId: 'inst-A' });

    // Invalid signature -> 400 and no DB write
    const resBad = makeRes();
    await stripeWebhook({ headers: { 'stripe-signature': 't=1,v1=deadbeef' }, body: Buffer.from(JSON.stringify(validEvent)) } as any, resBad);
    expect(resBad.statusCode).toBe(400);
    expect(paymentsStore.length).toBe(1);
  });

  it('ignores unpaid checkout.session.completed and rejects missing order/user identifiers (400)', async () => {
    const unpaidEvent = {
      id: 'evt_unpaid',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_unpaid_1', payment_status: 'unpaid', amount_total: 10000, metadata: { userId: 'u-valid' } } },
    };
    const resUnpaid = makeRes();
    await stripeWebhook(makeSignedStripeReq(unpaidEvent, webhookSecret), resUnpaid);
    expect(resUnpaid.statusCode).toBe(200);
    expect(paymentsStore.length).toBe(0);

    const missingOrderEvent = {
      id: 'evt_missing',
      type: 'checkout.session.completed',
      data: { object: { id: '', payment_status: 'paid', amount_total: 10000, metadata: { userId: 'u-valid' } } },
    };
    const resMissing = makeRes();
    await stripeWebhook(makeSignedStripeReq(missingOrderEvent, webhookSecret), resMissing);
    expect(resMissing.statusCode).toBe(400);
  });

  it('serializes two simultaneous Promise.all deliveries of the same paid event (exactly 1 payment created)', async () => {
    const concurrentEvent = {
      id: 'evt_conc_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_conc_1', payment_status: 'paid', amount_total: 15000, metadata: { userId: 'u-valid' } } },
    };
    const res1 = makeRes();
    const res2 = makeRes();
    await Promise.all([
      stripeWebhook(makeSignedStripeReq(concurrentEvent, webhookSecret), res1),
      stripeWebhook(makeSignedStripeReq(concurrentEvent, webhookSecret), res2),
    ]);
    expect(res1.statusCode).toBe(200);
    expect(res2.statusCode).toBe(200);
    expect(paymentsStore.length).toBe(1);
  });

  it('prevents payment_intent.payment_failed from downgrading or duplicating an already COMPLETED payment', async () => {
    paymentsStore.push({ id: 'pay-existing', providerOrderId: 'pi_done_1', status: 'COMPLETED', amount: 100, userId: 'u-valid' });
    const failEvent = {
      id: 'evt_fail_after_done',
      type: 'payment_intent.payment_failed',
      data: { object: { id: 'pi_done_1', amount: 10000, metadata: { userId: 'u-valid' } } },
    };
    const resFail = makeRes();
    await stripeWebhook(makeSignedStripeReq(failEvent, webhookSecret), resFail);
    expect(resFail.statusCode).toBe(200);
    expect(paymentsStore.length).toBe(1);
    expect(paymentsStore[0].status).toBe('COMPLETED');
  });
});
