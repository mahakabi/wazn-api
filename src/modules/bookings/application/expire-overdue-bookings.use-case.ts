import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { BOOKING_REPOSITORY, type BookingRepository } from '../domain/ports/booking-repository';
import { PAYMENT_GATEWAY, type PaymentGateway } from '../domain/ports/payment-gateway';

/**
 * Unpaid holds expire after the payment window. Paid codes not used at the desk within
 * their validity expire and are refunded in full.
 */
@Injectable()
export class ExpireOverdueBookingsUseCase {
  constructor(
    @Inject(BOOKING_REPOSITORY) private readonly bookings: BookingRepository,
    @Inject(PAYMENT_GATEWAY) private readonly payments: PaymentGateway,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const { expired, refunds } = await this.bookings.expireOverdue(this.clock.now());
    for (const refund of refunds) {
      await this.payments.refund(refund.paymentRef, refund.amount);
    }
    return expired;
  }
}
