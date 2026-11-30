import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  type ChargeRequest,
  type ChargeResult,
  type HostedPayment,
  type PaymentGateway,
} from '../domain/ports/payment-gateway';

/** Card numbers ending in this are declined, to test the failure path. */
export const MOCK_DECLINED_CARD_SUFFIX = '0002';

/**
 * Stands in for a real processor (Moyasar / Tap / HyperPay) until one is contracted.
 * Approves everything except cards ending in 0002; no money moves.
 */
@Injectable()
export class MockPaymentGateway implements PaymentGateway {
  private readonly logger = new Logger(MockPaymentGateway.name);
  readonly hostedCheckout = null;

  findPayment(): Promise<HostedPayment | null> {
    return Promise.resolve(null);
  }

  charge(request: ChargeRequest): Promise<ChargeResult> {
    if (request.cardNumber?.endsWith(MOCK_DECLINED_CARD_SUFFIX) === true) {
      this.logger.log(`Declined ${request.amount} SAR for ${request.reference} (test card)`);
      return Promise.resolve({ approved: false, reason: 'card_declined' });
    }
    const paymentRef = `mock_${randomUUID()}`;
    this.logger.log(`Charged ${request.amount} SAR via ${request.method} for ${request.reference}`);
    return Promise.resolve({ approved: true, paymentRef });
  }

  refund(paymentRef: string, amount: number): Promise<void> {
    this.logger.log(`Refunded ${amount} SAR on ${paymentRef}`);
    return Promise.resolve();
  }
}
