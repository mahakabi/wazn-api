import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { CouponInvalidError } from '../../coupons/domain/errors/coupon-invalid.error';
import { couponProblem } from '../../coupons/domain/coupon';
import { SETTINGS_READER, type SettingsReader } from '../../settings/domain/settings-reader';
import { amountDue, type BookingRecord } from '../domain/booking-record';
import { effectiveStatus } from '../domain/booking-status';
import { toMemberBookingView } from '../domain/booking-view-builder';
import { type MemberBookingView } from '../domain/booking-views';
import { BookingAlreadyPaidError } from '../domain/errors/booking-already-paid.error';
import { BookingNotFoundError } from '../domain/errors/booking-not-found.error';
import { PaymentDeclinedError } from '../domain/errors/payment-declined.error';
import { type PaymentMethod } from '../domain/payment-method';
import { BOOKING_REPOSITORY, type BookingRepository } from '../domain/ports/booking-repository';
import { COUPON_LEDGER, type CouponLedger } from '../domain/ports/coupon-ledger';
import { PAYMENT_GATEWAY, type PaymentGateway } from '../domain/ports/payment-gateway';
import { assertOpen } from './assert-issued';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface PayBookingInput {
  readonly method: PaymentMethod;
  readonly cardNumber: string | null;
}

/**
 * Charges the locked price + joining fee. On success the booking becomes ISSUED and its
 * code is valid at the front desk for `code_validity_days`.
 */
@Injectable()
export class PayBookingUseCase {
  constructor(
    @Inject(BOOKING_REPOSITORY) private readonly bookings: BookingRepository,
    @Inject(PAYMENT_GATEWAY) private readonly payments: PaymentGateway,
    @Inject(SETTINGS_READER) private readonly settings: SettingsReader,
    @Inject(COUPON_LEDGER) private readonly coupons: CouponLedger,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(
    userId: string,
    bookingId: string,
    input: PayBookingInput,
  ): Promise<MemberBookingView> {
    return this.settle(userId, bookingId, async (booking, amount) => {
      const charge = await this.payments.charge({
        amount,
        method: input.method,
        cardNumber: input.cardNumber,
        reference: booking.id,
      });
      return charge.approved ? { paymentRef: charge.paymentRef, method: input.method } : null;
    });
  }

  /**
   * The member paid in the provider's hosted form (Moyasar) and came back with its payment id.
   * The payment is read from the provider and must be paid, in SAR, for this booking and amount.
   */
  async confirmHosted(
    userId: string,
    bookingId: string,
    paymentId: string,
  ): Promise<MemberBookingView> {
    const existing = await this.bookings.findForUser(bookingId, userId);
    // A reload of the return page after it already worked.
    if (existing !== null && existing.paymentRef === paymentId && existing.paidAt !== null) {
      return toMemberBookingView(existing, this.clock.now());
    }
    return this.settle(userId, bookingId, async (booking, amount) => {
      const payment = await this.payments.findPayment(paymentId);
      if (payment?.status !== 'paid') return null;
      const matches =
        payment.bookingId === booking.id &&
        payment.currency === 'SAR' &&
        payment.amountMinor === Math.round(amount * 100);
      if (!matches) {
        // Paid, but not for this booking or this total (e.g. the coupon changed): give it back.
        await this.payments.refund(payment.id, payment.amountMinor / 100);
        return null;
      }
      return { paymentRef: payment.id, method: payment.method };
    });
  }

  private async settle(
    userId: string,
    bookingId: string,
    pay: (
      booking: BookingRecord,
      amount: number,
    ) => Promise<{ readonly paymentRef: string; readonly method: PaymentMethod } | null>,
  ): Promise<MemberBookingView> {
    const now = this.clock.now();
    const booking = await this.bookings.findForUser(bookingId, userId);
    if (booking === null) throw new BookingNotFoundError();
    const status = effectiveStatus(booking, now);
    if (status === 'ISSUED') throw new BookingAlreadyPaidError();
    assertOpen(status);

    // The coupon use is taken before charging, so the last use can't be sold twice.
    const { couponId } = booking;
    if (couponId !== null && !(await this.coupons.redeem(couponId, now))) {
      throw new CouponInvalidError(
        couponProblem(await this.coupons.findById(couponId), now) ?? 'EXHAUSTED',
      );
    }
    const releaseCoupon = async (): Promise<void> => {
      if (couponId !== null) await this.coupons.release(couponId);
    };

    const amount = amountDue(booking);
    const charge = await pay(booking, amount).catch(async (error: unknown) => {
      await releaseCoupon();
      throw error;
    });
    if (charge === null) {
      await releaseCoupon();
      throw new PaymentDeclinedError();
    }

    const { codeValidityDays } = await this.settings.get();
    const validUntil = new Date(now.getTime() + codeValidityDays * MS_PER_DAY);
    const paid = await this.bookings.markPaid({
      bookingId: booking.id,
      method: charge.method,
      reference: charge.paymentRef,
      at: now,
      validUntil,
    });
    if (!paid) {
      // Cancelled or expired while the charge was running: give the money back.
      await this.payments.refund(charge.paymentRef, amount);
      await releaseCoupon();
      const latest = await this.bookings.findForUser(bookingId, userId);
      assertOpen(latest ? effectiveStatus(latest, now) : 'CANCELLED');
      throw new BookingAlreadyPaidError();
    }
    return toMemberBookingView(
      {
        ...booking,
        status: 'ISSUED',
        paidAt: now,
        paymentMethod: charge.method,
        paymentRef: charge.paymentRef,
        expiresAt: validUntil,
      },
      now,
    );
  }
}
