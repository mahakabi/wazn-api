import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { amountDue } from '../domain/booking-record';
import { effectiveStatus } from '../domain/booking-status';
import { toMemberBookingView } from '../domain/booking-view-builder';
import { type MemberBookingView } from '../domain/booking-views';
import { BookingNotFoundError } from '../domain/errors/booking-not-found.error';
import { BOOKING_REPOSITORY, type BookingRepository } from '../domain/ports/booking-repository';
import { COUPON_LEDGER, type CouponLedger } from '../domain/ports/coupon-ledger';
import { PAYMENT_GATEWAY, type PaymentGateway } from '../domain/ports/payment-gateway';
import { assertOpen } from './assert-issued';

/**
 * The member cancels before checking in. Unpaid: the hold is released. Paid: the full
 * amount is refunded.
 */
@Injectable()
export class CancelBookingUseCase {
  constructor(
    @Inject(BOOKING_REPOSITORY) private readonly bookings: BookingRepository,
    @Inject(PAYMENT_GATEWAY) private readonly payments: PaymentGateway,
    @Inject(COUPON_LEDGER) private readonly coupons: CouponLedger,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, bookingId: string): Promise<MemberBookingView> {
    const now = this.clock.now();
    const booking = await this.bookings.findForUser(bookingId, userId);
    if (booking === null) throw new BookingNotFoundError();
    assertOpen(effectiveStatus(booking, now));

    const refundedAt = booking.paymentRef === null ? null : now;
    if (!(await this.bookings.cancel(booking.id, now, refundedAt))) {
      // Confirmed or expired between the read and the write: report what it is now.
      const latest = await this.bookings.findForUser(bookingId, userId);
      assertOpen(latest ? effectiveStatus(latest, now) : 'CANCELLED');
    }
    if (booking.paymentRef !== null) {
      await this.payments.refund(booking.paymentRef, amountDue(booking));
      // A refunded booking gives its coupon use back.
      if (booking.couponId !== null) await this.coupons.release(booking.couponId);
    }
    return toMemberBookingView({ ...booking, status: 'CANCELLED', refundedAt }, now);
  }
}
