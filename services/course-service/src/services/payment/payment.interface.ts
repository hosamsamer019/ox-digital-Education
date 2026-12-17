/**
 * Payment Provider Interface
 * 
 * All payment providers (Paymob, Fawry, Stripe) must implement this interface.
 * This enables hot-swapping providers without changing business logic.
 */

export interface PaymentIntent {
  providerOrderId: string;
  redirectUrl?: string;     // For redirect-based flows (Paymob, Fawry)
  clientSecret?: string;    // For Stripe Elements
  provider: string;
}

export type PaymentProviderState =
  | 'PAID'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'FAILED'
  | 'VOIDED'
  | 'REFUNDED'
  | 'UNKNOWN';

export interface PaymentVerification {
  success: boolean;
  signatureValid?: boolean;
  /** Phase 1.10 (SEC-03): Explicit provider state so non-terminal PENDING/AUTHORIZED callbacks never brick PENDING rows */
  paymentState?: PaymentProviderState;
  providerOrderId: string;
  amount: number;
  currency: string;
  metadata?: Record<string, any>;
}

export interface IPaymentProvider {
  name: string;
  
  /**
   * Create a payment intent / order on the provider.
   */
  createPaymentIntent(params: {
    amount: number;
    currency: string;
    userId: string;
    courseId: string;
    institutionId?: string;
    customerEmail: string;
    customerName: string;
  }): Promise<PaymentIntent>;

  /**
   * Verify a payment callback / webhook from the provider.
   */
  verifyPayment(payload: any): Promise<PaymentVerification>;
}
