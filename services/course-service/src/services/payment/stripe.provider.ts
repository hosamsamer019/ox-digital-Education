/**
 * Stripe Payment Provider
 * 
 * International payment gateway for future expansion.
 * Supports: Credit/Debit cards, Apple Pay, Google Pay.
 *
 * Flow:
 * 1. Create PaymentIntent on Stripe
 * 2. Return clientSecret to frontend for Stripe Elements
 * 3. Stripe sends webhook on payment completion
 */
import { IPaymentProvider, PaymentIntent, PaymentVerification } from './payment.interface.js';
import Stripe from 'stripe';

let cachedStripeClient: Stripe | null = null;
let cachedStripeKey: string | undefined;

// SEC-03: Lazy runtime initialization so ESM import order before dotenv.config() never breaks Stripe
function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  if (!cachedStripeClient || cachedStripeKey !== secretKey) {
    cachedStripeClient = new Stripe(secretKey, { apiVersion: '2024-12-18.acacia' as any });
    cachedStripeKey = secretKey;
  }
  return cachedStripeClient;
}

export class StripeProvider implements IPaymentProvider {
  name = 'stripe';

  async createPaymentIntent(params: {
    amount: number;
    currency: string;
    userId: string;
    courseId: string;
    institutionId?: string;
    customerEmail: string;
    customerName: string;
  }): Promise<PaymentIntent> {
    const stripe = getStripeClient();
    if (!stripe) throw new Error('Stripe is not configured');

    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(params.amount * 100), // Stripe uses cents
      currency: params.currency.toLowerCase(),
      metadata: {
        userId: params.userId,
        courseId: params.courseId,
        ...(params.institutionId ? { institutionId: params.institutionId } : {}),
        platform: 'math-platform',
      },
      receipt_email: params.customerEmail,
    });

    return {
      providerOrderId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret || undefined,
      provider: this.name,
    };
  }

  async verifyPayment(payload: any): Promise<PaymentVerification> {
    const stripe = getStripeClient();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!stripe || !webhookSecret) {
      throw Object.assign(new Error('Stripe webhook verification secret is not configured'), {
        code: 'MISSING_PROVIDER_SECRET',
      });
    }

    if (!payload?.signature || !Buffer.isBuffer(payload?.rawBody)) {
      return {
        success: false,
        signatureValid: false,
        providerOrderId: '',
        amount: 0,
        currency: 'EGP',
      };
    }

    // Verify webhook signature using raw Buffer body
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(
        payload.rawBody,
        payload.signature,
        webhookSecret
      );
    } catch {
      return {
        success: false,
        signatureValid: false,
        providerOrderId: '',
        amount: 0,
        currency: 'EGP',
      };
    }

    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session;
      const paymentIntentId = typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id || '';
      const canonicalOrderId = paymentIntentId || session.id || '';
      const isPaid = session.payment_status === 'paid';
      return {
        success: isPaid,
        signatureValid: true,
        // Phase 1.10 (SEC-03): unpaid checkout session is non-terminal PENDING (never brick as FAILED)
        paymentState: isPaid ? 'PAID' : 'PENDING',
        providerOrderId: canonicalOrderId,
        amount: typeof session.amount_total === 'number' ? session.amount_total / 100 : 0,
        currency: session.currency ? session.currency.toUpperCase() : '',
        metadata: { ...(session.metadata || {}), checkoutSessionId: session.id, paymentIntentId },
      };
    }

    if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object as Stripe.PaymentIntent;
      // Phase 1.12 (PAY-07): Prefer authoritative amount_received when present so partial captures cannot pass as full payment
      const settledMinor = typeof intent.amount_received === 'number' ? intent.amount_received : intent.amount;
      return {
        success: true,
        signatureValid: true,
        paymentState: 'PAID',
        providerOrderId: intent.id,
        amount: settledMinor / 100,
        currency: typeof intent.currency === 'string' ? intent.currency.toUpperCase() : '',
        metadata: intent.metadata,
      };
    }

    if (event.type === 'payment_intent.payment_failed') {
      const intent = event.data.object as Stripe.PaymentIntent;
      return {
        success: false,
        signatureValid: true,
        paymentState: 'FAILED',
        providerOrderId: intent.id,
        amount: intent.amount / 100,
        currency: typeof intent.currency === 'string' ? intent.currency.toUpperCase() : '',
        metadata: intent.metadata,
      };
    }

    return {
      success: false,
      signatureValid: true,
      providerOrderId: '',
      amount: 0,
      currency: 'USD',
    };
  }
}
