import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { couponDiscount, couponProblem, normalizeCouponCode } from '../../coupons/domain/coupon';
import { CouponInvalidError } from '../../coupons/domain/errors/coupon-invalid.error';
import { type BookingRecord } from '../domain/booking-record';
import { effectiveStatus } from '../domain/booking-status';
import { toMemberBookingView } from '../domain/booking-view-builder';
import { type MemberBookingView } from '../domain/booking-views';
import { BookingAlreadyPaidError } from '../domain/errors/booking-already-paid.error';
import { BookingNotFoundError } from '../domain/errors/booking-not-found.error';
import { BOOKING_REPOSITORY, type BookingRepository } from '../domain/ports/booking-repository';
import { COUPON_LEDGER, type CouponLedger } from '../domain/ports/coupon-ledger';
import { assertOpen } from './assert-issued';

/** Coupons change the price, so they can only be added or removed before payment. */
async function unpaidBooking(
  bookings: BookingRepository,
  userId: string,
  bookingId: string,
  now: Date,
): Promise<BookingRecord> {
  const booking = await bookings.findForUser(bookingId, userId);
  if (booking === null) throw new BookingNotFoundError();
  const status = effectiveStatus(booking, now);
  if (status === 'ISSUED') throw new BookingAlreadyPaidError();
  assertOpen(status);
  return booking;
}

/** The member types a gym coupon on the payment screen; the discount shows before paying. */
@Injectable()
export class ApplyCouponUseCase {
  constructor(
    @Inject(BOOKING_REPOSITORY) private readonly bookings: BookingRepository,
    @Inject(COUPON_LEDGER) private readonly coupons: CouponLedger,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, bookingId: string, rawCode: string): Promise<MemberBookingView> {
    const now = this.clock.now();
    const booking = await unpaidBooking(this.bookings, userId, bookingId, now);
    const code = normalizeCouponCode(rawCode);
    const coupon = await this.coupons.findForGym(booking.place.gymId, code);
    const problem = couponProblem(coupon, now);
    if (coupon === null || problem !== null) throw new CouponInvalidError(problem ?? 'NOT_FOUND');

    const discount = couponDiscount(coupon, booking.lockedPrice);
    if (!(await this.bookings.setCoupon({ bookingId, couponId: coupon.id, discount, at: now }))) {
      await unpaidBooking(this.bookings, userId, bookingId, now);
    }
    return toMemberBookingView(
      { ...booking, couponId: coupon.id, couponCode: coupon.code, discount },
      now,
    );
  }
}

@Injectable()
export class RemoveCouponUseCase {
  constructor(
    @Inject(BOOKING_REPOSITORY) private readonly bookings: BookingRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, bookingId: string): Promise<MemberBookingView> {
    const now = this.clock.now();
    const booking = await unpaidBooking(this.bookings, userId, bookingId, now);
    if (booking.couponId !== null) {
      await this.bookings.setCoupon({ bookingId, couponId: null, discount: 0, at: now });
    }
    return toMemberBookingView({ ...booking, couponId: null, couponCode: null, discount: 0 }, now);
  }
}
