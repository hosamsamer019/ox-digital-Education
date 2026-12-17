/**
 * Paymob Payment Provider
 * 
 * Egypt-focused payment gateway supporting:
 * - Credit/Debit cards
 * - Mobile wallets (Vodafone Cash, etc.)
 * - Fawry reference codes
 * 
 * Flow:
 * 1. Authenticate → get auth token
 * 2. Create order
 * 3. Generate payment key
 * 4. Redirect user to Paymob hosted checkout
 * 5. Receive webhook callback with transaction result
 */
import { IPaymentProvider, PaymentIntent, PaymentVerification } from './payment.interface.js';
import crypto from 'crypto';

const PAYMOB_API_KEY = process.env.PAYMOB_API_KEY;
const PAYMOB_INTEGRATION_ID = process.env.PAYMOB_INTEGRATION_ID;
const PAYMOB_HMAC_SECRET = process.env.PAYMOB_HMAC_SECRET;
const PAYMOB_IFRAME_ID = process.env.PAYMOB_IFRAME_ID || '0';

export class PaymobProvider implements IPaymentProvider {
  name = 'paymob';

  private async authenticate(): Promise<string> {
    const apiKey = process.env.PAYMOB_API_KEY || PAYMOB_API_KEY;
    if (!apiKey) {
      throw Object.assign(new Error('PAYMOB_API_KEY is not configured'), { code: 'MISSING_PROVIDER_SECRET' });
    }
    const res = await fetch('https://accept.paymob.com/api/auth/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey }),
    });
    if (!res.ok) {
      throw new Error(`Paymob authentication failed with HTTP ${res.status}`);
    }
    const data = await res.json();
    if (!data?.token) {
      throw new Error('Paymob authentication returned missing token');
    }
    return data.token;
  }

  async createPaymentIntent(params: {
    amount: number;
    currency: string;
    userId: string;
    courseId: string;
    customerEmail: string;
    customerName: string;
  }): Promise<PaymentIntent> {
    // 1. Authenticate
    const authToken = await this.authenticate();

    // 2. Create Order
    const orderRes = await fetch('https://accept.paymob.com/api/ecommerce/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_token: authToken,
        delivery_needed: false,
        amount_cents: Math.round(params.amount * 100),
        currency: params.currency,
        merchant_order_id: `${params.userId}_${params.courseId}_${Date.now()}`,
        items: [{ name: `Course ${params.courseId}`, amount_cents: Math.round(params.amount * 100), quantity: 1 }],
      }),
    });
    if (!orderRes.ok) {
      throw new Error(`Paymob order creation failed with HTTP ${orderRes.status}`);
    }
    const order = await orderRes.json();
    if (order?.id === undefined || order?.id === null || String(order.id).trim() === '') {
      throw new Error('Paymob order creation returned missing order.id');
    }

    // 3. Generate Payment Key
    const [firstName, ...lastParts] = params.customerName.split(' ');
    const lastName = lastParts.join(' ') || firstName;

    const integrationIdRaw = (process.env.PAYMOB_INTEGRATION_ID || PAYMOB_INTEGRATION_ID || '').trim();
    const iframeId = (process.env.PAYMOB_IFRAME_ID || PAYMOB_IFRAME_ID || '').trim();
    if (!integrationIdRaw || !iframeId || iframeId === '0') {
      throw Object.assign(new Error('PAYMOB_INTEGRATION_ID or PAYMOB_IFRAME_ID is not configured'), { code: 'MISSING_PROVIDER_SECRET' });
    }
    const paymentKeyRes = await fetch('https://accept.paymob.com/api/acceptance/payment_keys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_token: authToken,
        amount_cents: Math.round(params.amount * 100),
        expiration: 3600,
        order_id: order.id,
        billing_data: {
          first_name: firstName,
          last_name: lastName,
          email: params.customerEmail,
          phone_number: 'NA',
          apartment: 'NA', building: 'NA', floor: 'NA', street: 'NA',
          city: 'Cairo', country: 'EG', state: 'Cairo',
          shipping_method: 'NA', postal_code: 'NA',
        },
        currency: params.currency,
        integration_id: parseInt(integrationIdRaw, 10),
      }),
    });
    if (!paymentKeyRes.ok) {
      throw new Error(`Paymob payment key generation failed with HTTP ${paymentKeyRes.status}`);
    }
    const paymentKey = await paymentKeyRes.json();
    if (!paymentKey?.token) {
      throw new Error('Paymob payment key generation returned missing token');
    }

    return {
      providerOrderId: String(order.id),
      redirectUrl: `https://accept.paymob.com/api/acceptance/iframes/${iframeId}?payment_token=${paymentKey.token}`,
      provider: this.name,
    };
  }

  async verifyPayment(payload: any): Promise<PaymentVerification> {
    // SEC-03: Fail-closed when Paymob HMAC secret is missing
    const hmacSecret = process.env.PAYMOB_HMAC_SECRET || PAYMOB_HMAC_SECRET;
    if (!hmacSecret || hmacSecret.trim().length === 0) {
      throw Object.assign(new Error('PAYMOB_HMAC_SECRET is not configured'), { code: 'MISSING_PROVIDER_SECRET' });
    }

    // Phase 1.8 (SEC-03): Accept HMAC from query/body (`hmac`) or `x-paymob-hmac` header (`signature`)
    const providedHmac = typeof payload?.hmac === 'string' && payload.hmac.trim()
      ? payload.hmac.trim()
      : (typeof payload?.signature === 'string' ? payload.signature.trim() : '');
    if (!providedHmac || !payload?.obj || typeof payload.obj !== 'object') {
      return {
        success: false,
        signatureValid: false,
        providerOrderId: '',
        amount: 0,
        currency: '',
      };
    }

    // Paymob sends HMAC in the callback for verification
    const hmacFields = [
      'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction',
      'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded',
      'is_standalone_payment', 'is_voided', 'order', 'owner', 'pending',
      'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
    ];

    const concatenated = hmacFields.map(f => {
      const keys = f.split('.');
      let val = payload.obj;
      for (const k of keys) val = val?.[k];
      // SEC-03: In real Paymob callbacks `obj.order` is an object `{ id: ... }`; extract `.id` instead of `"[object Object]"`
      if (f === 'order' && val && typeof val === 'object') {
        val = val.id;
      }
      return String(val ?? '');
    }).join('');

    const computedHmac = crypto
      .createHmac('sha512', hmacSecret)
      .update(concatenated)
      .digest('hex')
      .toLowerCase();

    // SEC-03: Constant-time HMAC comparison (case-normalized hex)
    const expectedBuf = Buffer.from(computedHmac, 'utf8');
    const providedBuf = Buffer.from(providedHmac.toLowerCase(), 'utf8');
    const isValid = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

    // Extract order ID safely whether obj.order is `{ id: ... }` or a primitive ID
    const rawOrder = payload.obj?.order;
    const rawOrderId = rawOrder && typeof rawOrder === 'object' ? rawOrder.id : rawOrder;
    const providerOrderId = isValid && rawOrderId !== undefined && rawOrderId !== null ? String(rawOrderId).trim() : '';

    // Reject forged/invalid HMAC immediately with signatureValid: false (400) before checking integration config
    if (!isValid) {
      return {
        success: false,
        signatureValid: false,
        paymentState: 'FAILED',
        providerOrderId: '',
        amount: 0,
        currency: '',
      };
    }

    // Phase 1.10 (SEC-03): Explicit Paymob state machine + fail-closed integration_id + settled capture check.
    // Official Paymob merchant specification is not present in this repo; fail closed on missing integration_id
    // and uncaptured auth-only holds, and keep non-terminal pending/authorized states non-destructive.
    const obj = payload.obj;
    const configuredIntegrationId = (process.env.PAYMOB_INTEGRATION_ID || PAYMOB_INTEGRATION_ID || '').trim();
    if (!configuredIntegrationId) {
      throw Object.assign(new Error('PAYMOB_INTEGRATION_ID is not configured'), { code: 'MISSING_PROVIDER_SECRET' });
    }
    const integrationMatches = String(obj?.integration_id ?? '').trim() === configuredIntegrationId;
    const amountCents = Number(obj?.amount_cents);
    const hasValidAmount = Number.isInteger(amountCents) && amountCents > 0;
    const currency = typeof obj?.currency === 'string' && obj.currency.trim() ? obj.currency.trim().toUpperCase() : '';

    // Auth-only hold (is_auth === true without capture or standalone settlement) is NOT settled payment
    const isUncapturedAuth = obj?.is_auth === true && obj?.is_capture !== true && obj?.is_standalone_payment !== true;

    let paymentState: PaymentVerification['paymentState'] = 'UNKNOWN';
    if (!integrationMatches) {
      // Phase 1.12 (PAY-07): Wrong integration_id must NOT return FAILED and brick another integration's PENDING order
      paymentState = 'UNKNOWN';
    } else if (obj?.is_voided === true) {
      paymentState = 'VOIDED';
    } else if (obj?.is_refunded === true) {
      paymentState = 'REFUNDED';
    } else if (obj?.pending === true) {
      paymentState = 'PENDING';
    } else if (obj?.error_occured === true || obj?.success !== true) {
      paymentState = 'FAILED';
    } else if (isUncapturedAuth) {
      paymentState = 'AUTHORIZED';
    } else if (hasValidAmount && Boolean(currency)) {
      paymentState = 'PAID';
    } else {
      paymentState = 'FAILED';
    }

    return {
      success: paymentState === 'PAID',
      signatureValid: true,
      paymentState,
      providerOrderId,
      amount: hasValidAmount ? amountCents / 100 : 0,
      currency,
    };
  }
}
