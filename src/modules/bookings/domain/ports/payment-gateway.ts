import { type PaymentMethod } from '../payment-method';

export interface ChargeRequest {
  /** Whole SAR. */
  readonly amount: number;
  readonly method: PaymentMethod;
  /** Card number for MADA / CARD; Apple Pay sends a token instead (not needed by the mock). */
  readonly cardNumber: string | null;
  /** Our booking id, so the gateway can de-duplicate retries. */
  readonly reference: string;
}

export type ChargeResult =
  | { readonly approved: true; readonly paymentRef: string }
  | { readonly approved: false; readonly reason: string };

/** Where the member types the card: the provider's own hosted form (card data never reaches us). */
export interface HostedCheckout {
  readonly provider: 'moyasar';
  readonly publishableKey: string;
}

/** A payment made in the hosted form, as the provider reports it (never as the browser says). */
export interface HostedPayment {
  readonly id: string;
  readonly status: 'paid' | 'failed' | 'pending';
  /** Smallest unit (halalas). */
  readonly amountMinor: number;
  readonly currency: string;
  /** The booking id we put in the payment's metadata. */
  readonly bookingId: string | null;
  readonly method: PaymentMethod;
  readonly message: string | null;
}

/** The card processor (Moyasar, Tap, HyperPay…). */
export interface PaymentGateway {
  /** Null = the built-in test checkout (card number posted to us, no money moves). */
  readonly hostedCheckout: HostedCheckout | null;
  charge(request: ChargeRequest): Promise<ChargeResult>;
  findPayment(paymentId: string): Promise<HostedPayment | null>;
  refund(paymentRef: string, amount: number): Promise<void>;
}

export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');
