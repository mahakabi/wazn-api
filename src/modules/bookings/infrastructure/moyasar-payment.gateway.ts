import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../config/app-config.service';
import { type PaymentMethod } from '../domain/payment-method';
import {
  type ChargeResult,
  type HostedCheckout,
  type HostedPayment,
  type PaymentGateway,
} from '../domain/ports/payment-gateway';

const BASE = 'https://api.moyasar.com/v1';
const TIMEOUT_MS = 10_000;

interface MoyasarPayment {
  id?: string;
  status?: string;
  amount?: number;
  currency?: string;
  metadata?: Record<string, unknown> | null;
  source?: { type?: string; company?: string; message?: string | null } | null;
}

function methodOf(payment: MoyasarPayment): PaymentMethod {
  if (payment.source?.type === 'applepay') return 'APPLE_PAY';
  return payment.source?.company === 'mada' ? 'MADA' : 'CARD';
}

function statusOf(status: string | undefined): HostedPayment['status'] {
  if (status === 'paid' || status === 'captured') return 'paid';
  if (status === 'failed' || status === 'voided' || status === 'refunded') return 'failed';
  return 'pending';
}

/**
 * Moyasar (test keys = sandbox, no real money). The member pays in Moyasar's own form;
 * we read the payment back with the secret key before issuing a booking.
 */
@Injectable()
export class MoyasarPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(MoyasarPaymentGateway.name);
  private readonly secretKey: string;
  readonly hostedCheckout: HostedCheckout;

  constructor(config: AppConfigService) {
    this.secretKey = config.get('MOYASAR_SECRET_KEY');
    this.hostedCheckout = {
      provider: 'moyasar',
      publishableKey: config.get('MOYASAR_PUBLISHABLE_KEY'),
    };
  }

  /** Cards are never posted to us with Moyasar: the hosted form takes them. */
  charge(): Promise<ChargeResult> {
    return Promise.resolve({ approved: false, reason: 'use_hosted_form' });
  }

  async findPayment(paymentId: string): Promise<HostedPayment | null> {
    const response = await this.call(`/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Moyasar answered ${response.status}`);
    const payment = (await response.json()) as MoyasarPayment;
    const bookingId = payment.metadata?.booking_id;
    return {
      id: payment.id ?? paymentId,
      status: statusOf(payment.status),
      amountMinor: payment.amount ?? 0,
      currency: payment.currency ?? '',
      bookingId: typeof bookingId === 'string' ? bookingId : null,
      method: methodOf(payment),
      message: payment.source?.message ?? null,
    };
  }

  async refund(paymentRef: string, amount: number): Promise<void> {
    if (paymentRef.startsWith('mock_')) {
      this.logger.log(`Skipped refund of test-checkout payment ${paymentRef}`);
      return;
    }
    const response = await this.call(`/payments/${encodeURIComponent(paymentRef)}/refund`, {
      method: 'POST',
      body: JSON.stringify({ amount: Math.round(amount * 100) }),
    });
    if (!response.ok) throw new Error(`Moyasar refund answered ${response.status}`);
    this.logger.log(`Refunded ${amount} SAR on ${paymentRef}`);
  }

  private call(path: string, init: RequestInit): Promise<Response> {
    const auth = Buffer.from(`${this.secretKey}:`).toString('base64');
    return fetch(`${BASE}${path}`, {
      ...init,
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  }
}
