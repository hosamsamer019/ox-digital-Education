/**
 * Fawry Payment Provider
 * 
 * Egypt-focused payment gateway supporting:
 * - Fawry reference code (pay at any Fawry outlet)
 * - Credit/Debit cards
 * 
 * Flow:
 * 1. Create charge request with hashed signature
 * 2. User receives a reference number
 * 3. User pays at any Fawry retail point or via Fawry app
 * 4. Fawry sends server-to-server callback
 */
import { IPaymentProvider, PaymentIntent, PaymentVerification } from './payment.interface.js';
import crypto from 'crypto';

const FAWRY_MERCHANT_CODE = process.env.FAWRY_MERCHANT_CODE;
const FAWRY_SECURITY_KEY = process.env.FAWRY_SECURITY_KEY;
const FAWRY_BASE_URL = process.env.FAWRY_BASE_URL || 'https://atfawry.fawrystaging.com'; // staging

export class FawryProvider implements IPaymentProvider {
  name = 'fawry';

  async createPaymentIntent(params: {
    amount: number;
    currency: string;
    userId: string;
    courseId: string;
    customerEmail: string;
    customerName: string;
  }): Promise<PaymentIntent> {
    const merchantCode = process.env.FAWRY_MERCHANT_CODE || FAWRY_MERCHANT_CODE;
    const securityKey = process.env.FAWRY_SECURITY_KEY || FAWRY_SECURITY_KEY;
    const baseUrl = process.env.FAWRY_BASE_URL || FAWRY_BASE_URL;
    if (!merchantCode || !securityKey) {
      throw Object.assign(new Error('FAWRY_MERCHANT_CODE or FAWRY_SECURITY_KEY is not configured'), { code: 'MISSING_PROVIDER_SECRET' });
    }
    const merchantRefNum = `ORDER_${params.userId}_${Date.now()}`;
    const itemCode = `COURSE_${params.courseId}`;

    // Fawry requires SHA-256 signature
    const signatureString = [
      merchantCode,
      merchantRefNum,
      params.customerEmail,
      'PAYATFAWRY',
      params.amount.toFixed(2),
      itemCode,
      '1', // quantity
      securityKey,
    ].join('');

    const signature = crypto.createHash('sha256').update(signatureString).digest('hex');

    const chargeRequest = {
      merchantCode,
      merchantRefNum,
      customerProfileId: params.userId,
      customerEmail: params.customerEmail,
      customerName: params.customerName,
      paymentMethod: 'PAYATFAWRY',
      chargeItems: [{
        itemId: itemCode,
        description: `Course Enrollment`,
        price: params.amount,
        quantity: 1,
      }],
      signature,
      returnUrl: `${process.env.CLIENT_URL}/payment/callback?provider=fawry`,
    };

    const res = await fetch(`${baseUrl}/ECommerceWeb/Fawry/payments/charge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(chargeRequest),
    });
    if (!res.ok) {
      throw new Error(`Fawry charge creation failed with HTTP ${res.status}`);
    }
    const data = await res.json();

    return {
      providerOrderId: data.referenceNumber || merchantRefNum,
      redirectUrl: data.redirectUrl,
      provider: this.name,
    };
  }

  async verifyPayment(payload: any): Promise<PaymentVerification> {
    // SEC-03: Fail-closed when Fawry merchant code or security key is missing
    const merchantCode = process.env.FAWRY_MERCHANT_CODE || FAWRY_MERCHANT_CODE;
    const securityKey = process.env.FAWRY_SECURITY_KEY || FAWRY_SECURITY_KEY;
    if (!merchantCode || !securityKey) {
      throw Object.assign(new Error('FAWRY_MERCHANT_CODE or FAWRY_SECURITY_KEY is not configured'), {
        code: 'MISSING_PROVIDER_SECRET',
      });
    }

    const providedSig = typeof payload?.messageSignature === 'string' ? payload.messageSignature.trim().toLowerCase() : '';
    if (
      !providedSig ||
      !payload?.fawryRefNumber ||
      payload.merchantRefNumber === undefined ||
      payload.orderAmount === undefined ||
      payload.orderStatus === undefined
    ) {
      return {
        success: false,
        signatureValid: false,
        providerOrderId: '',
        amount: 0,
        currency: '',
      };
    }

    // Fawry callback verification
    const expectedSignature = crypto
      .createHash('sha256')
      .update(`${merchantCode}${String(payload.merchantRefNumber)}${String(payload.fawryRefNumber)}${String(payload.orderAmount)}${String(payload.orderStatus)}${securityKey}`)
      .digest('hex')
      .toLowerCase();

    // SEC-03: Constant-time signature comparison (case-normalized hex)
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const providedBuf = Buffer.from(providedSig, 'utf8');
    const isValid = expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);

    // Phase 1.10 (SEC-03): Explicit Fawry state mapping — UNPAID/NEW stay PENDING (never terminal FAILED),
    // reject paymentAmount !== orderAmount, and fail closed when currency is missing.
    // Note: Official Fawry merchant specification is not present in this repo; real activation remains prohibited.
    const rawStatus = String(payload.orderStatus || '').trim().toUpperCase();
    const orderAmount = Number(payload.orderAmount);
    const orderMinor = Number.isFinite(orderAmount) && orderAmount > 0 ? Math.round(orderAmount * 100) : null;
    const hasPaymentAmountMismatch =
      payload.paymentAmount !== undefined &&
      payload.paymentAmount !== null &&
      (
        !Number.isFinite(Number(payload.paymentAmount)) ||
        orderMinor === null ||
        Math.round(Number(payload.paymentAmount) * 100) !== orderMinor
      );
    const currency = typeof payload.currency === 'string' && payload.currency.trim()
      ? payload.currency.trim().toUpperCase()
      : '';

    let paymentState: PaymentVerification['paymentState'] = 'UNKNOWN';
    if (!isValid) {
      paymentState = 'FAILED';
    } else if (rawStatus === 'UNPAID' || rawStatus === 'NEW' || rawStatus === 'PENDING') {
      paymentState = 'PENDING';
    } else if (rawStatus === 'REFUNDED') {
      paymentState = 'REFUNDED';
    } else if (rawStatus === 'PAID') {
      paymentState = (!hasPaymentAmountMismatch && Number.isFinite(orderAmount) && orderAmount > 0 && Boolean(currency))
        ? 'PAID'
        : 'FAILED';
    } else {
      paymentState = 'FAILED';
    }

    return {
      success: isValid && paymentState === 'PAID',
      signatureValid: isValid,
      paymentState,
      providerOrderId: isValid ? String(payload.fawryRefNumber || '') : '',
      amount: Number.isFinite(orderAmount) ? orderAmount : 0,
      currency,
      metadata: isValid && payload.merchantRefNumber ? { merchantRefNumber: String(payload.merchantRefNumber) } : undefined,
    };
  }
}
