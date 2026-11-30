import { FixedClock } from '../../../common/testing/fixed-clock';
import { BookingAlreadyPaidError } from '../domain/errors/booking-already-paid.error';
import { BookingCancelledError } from '../domain/errors/booking-cancelled.error';
import { BookingExpiredError } from '../domain/errors/booking-expired.error';
import { PaymentDeclinedError } from '../domain/errors/payment-declined.error';
import { CancelBookingUseCase } from './cancel-booking.use-case';
import { ExpireOverdueBookingsUseCase } from './expire-overdue-bookings.use-case';
import { PayBookingUseCase } from './pay-booking.use-case';
import { type HostedPayment } from '../domain/ports/payment-gateway';
import { FakePaymentGateway, StubSettingsReader } from './testing/booking-fakes';
import { CouponInvalidError } from '../../coupons/domain/errors/coupon-invalid.error';
import { ApplyCouponUseCase, RemoveCouponUseCase } from './booking-coupon.use-cases';
import { InMemoryCouponLedger } from './testing/in-memory-coupon.ledger';
import { InMemoryBookingRepository } from './testing/in-memory-booking.repository';

const NOW = new Date('2026-11-18T12:00:00Z');
const PLACE = {
  branchId: 'br1',
  district: 'Al Malqa',
  gymId: 'gym1',
  gymNameEn: 'Pulse',
  gymNameAr: 'بلس',
};
const CARD = { method: 'MADA' as const, cardNumber: '4111111111111111' };

describe('In-app payment', () => {
  let clock: FixedClock;
  let bookings: InMemoryBookingRepository;
  let payments: FakePaymentGateway;
  let pay: PayBookingUseCase;
  let cancel: CancelBookingUseCase;
  let coupons: InMemoryCouponLedger;

  beforeEach(async () => {
    clock = new FixedClock(NOW);
    bookings = new InMemoryBookingRepository(PLACE, { name: 'Sara', phone: '+966501234412' });
    payments = new FakePaymentGateway();
    coupons = new InMemoryCouponLedger([
      {
        id: 'c1',
        gymId: 'gym1',
        code: 'SUMMER25',
        kind: 'PERCENT',
        value: 25,
        maxRedemptions: 1,
        redemptions: 0,
        startsAt: new Date('2026-11-01T00:00:00Z'),
        endsAt: new Date('2026-12-01T00:00:00Z'),
        active: true,
      },
    ]);
    bookings.couponCodes.set('c1', 'SUMMER25');
    pay = new PayBookingUseCase(bookings, payments, new StubSettingsReader(), coupons, clock);
    cancel = new CancelBookingUseCase(bookings, payments, coupons, clock);
    await bookings.create({
      code: 'WZ-7K42',
      userId: 'member1',
      planId: 'plan3',
      offerId: null,
      lockedPrice: 599,
      joiningFee: 150,
      expiresAt: new Date(NOW.getTime() + 15 * 60_000),
    });
  });

  it('charges price + joining fee and issues a 7-day code', async () => {
    const booking = await pay.execute('member1', 'b1', CARD);

    expect(payments.charges).toEqual([
      { amount: 749, method: 'MADA', cardNumber: '4111111111111111', reference: 'b1' },
    ]);
    expect(booking).toMatchObject({
      status: 'ISSUED',
      totalAmount: 749,
      paymentMethod: 'MADA',
      paidAt: NOW,
    });
    expect(booking.expiresAt.toISOString()).toBe('2026-11-25T12:00:00.000Z');
  });

  it('keeps the booking unpaid when the card is declined', async () => {
    payments.declineNext = true;

    await expect(pay.execute('member1', 'b1', CARD)).rejects.toBeInstanceOf(PaymentDeclinedError);
    expect(bookings.rows[0]?.status).toBe('PENDING_PAYMENT');
  });

  it('does not charge twice', async () => {
    await pay.execute('member1', 'b1', CARD);

    await expect(pay.execute('member1', 'b1', CARD)).rejects.toBeInstanceOf(
      BookingAlreadyPaidError,
    );
    expect(payments.charges).toHaveLength(1);
  });

  it('refuses payment after the 15-minute hold', async () => {
    clock.advanceSeconds(15 * 60);

    await expect(pay.execute('member1', 'b1', CARD)).rejects.toBeInstanceOf(BookingExpiredError);
    expect(payments.charges).toHaveLength(0);
  });

  it('refunds in full when a paid booking is cancelled', async () => {
    await pay.execute('member1', 'b1', CARD);

    const cancelled = await cancel.execute('member1', 'b1');

    expect(cancelled).toMatchObject({ status: 'CANCELLED', refundedAt: NOW });
    expect(payments.refunds).toEqual([{ paymentRef: 'pay_1', amount: 749 }]);
    await expect(pay.execute('member1', 'b1', CARD)).rejects.toBeInstanceOf(BookingCancelledError);
  });

  it('cancels an unpaid hold without a refund', async () => {
    await cancel.execute('member1', 'b1');

    expect(payments.refunds).toEqual([]);
    expect(bookings.rows[0]).toMatchObject({ status: 'CANCELLED', refundedAt: null });
  });

  it('refunds paid codes that expire unused', async () => {
    await pay.execute('member1', 'b1', CARD);
    clock.advanceSeconds(7 * 24 * 60 * 60);

    const expired = await new ExpireOverdueBookingsUseCase(bookings, payments, clock).execute();

    expect(expired).toBe(1);
    expect(payments.refunds).toEqual([{ paymentRef: 'pay_1', amount: 749 }]);
    expect(bookings.rows[0]).toMatchObject({ status: 'EXPIRED', refundedAt: clock.now() });
  });

  describe('coupons', () => {
    let apply: ApplyCouponUseCase;

    beforeEach(() => {
      apply = new ApplyCouponUseCase(bookings, coupons, clock);
    });

    it('applies a coupon to the price, not the joining fee, and counts the use at payment', async () => {
      const applied = await apply.execute('member1', 'b1', ' summer25 ');
      expect(applied).toMatchObject({ discount: 149, couponCode: 'SUMMER25', totalAmount: 600 });
      expect(coupons.coupons[0]?.redemptions).toBe(0);

      await pay.execute('member1', 'b1', CARD);

      expect(payments.charges[0]?.amount).toBe(600);
      expect(coupons.coupons[0]?.redemptions).toBe(1);
    });

    it('rejects unknown and used-up coupons', async () => {
      await expect(apply.execute('member1', 'b1', 'NOPE')).rejects.toMatchObject({
        code: 'COUPON_INVALID',
        details: { reason: 'NOT_FOUND' },
      });
      const [first] = coupons.coupons;
      if (first === undefined) throw new Error('no coupon');
      coupons.coupons[0] = { ...first, redemptions: 1 };
      await expect(apply.execute('member1', 'b1', 'SUMMER25')).rejects.toBeInstanceOf(
        CouponInvalidError,
      );
    });

    it('gives the use back when the card is declined or the booking is refunded', async () => {
      await apply.execute('member1', 'b1', 'SUMMER25');
      payments.declineNext = true;
      await expect(pay.execute('member1', 'b1', CARD)).rejects.toBeInstanceOf(PaymentDeclinedError);
      expect(coupons.coupons[0]?.redemptions).toBe(0);

      await pay.execute('member1', 'b1', CARD);
      await cancel.execute('member1', 'b1');
      expect(coupons.coupons[0]?.redemptions).toBe(0);
      expect(payments.refunds).toEqual([{ paymentRef: 'pay_2', amount: 600 }]);
    });

    it('can be removed before paying, not after', async () => {
      const remove = new RemoveCouponUseCase(bookings, clock);
      await apply.execute('member1', 'b1', 'SUMMER25');
      await expect(remove.execute('member1', 'b1')).resolves.toMatchObject({
        discount: 0,
        totalAmount: 749,
      });
      await pay.execute('member1', 'b1', CARD);
      await expect(remove.execute('member1', 'b1')).rejects.toBeInstanceOf(BookingAlreadyPaidError);
    });
  });

  describe('hosted checkout (Moyasar)', () => {
    const paid = (over: Partial<HostedPayment> = {}): HostedPayment => ({
      id: 'mys_1',
      status: 'paid',
      amountMinor: 74_900,
      currency: 'SAR',
      bookingId: 'b1',
      method: 'MADA',
      message: null,
      ...over,
    });

    it('issues the booking when the payment is paid for this booking and total', async () => {
      payments.hosted.set('mys_1', paid());

      const booking = await pay.confirmHosted('member1', 'b1', 'mys_1');

      expect(booking).toMatchObject({ status: 'ISSUED', paymentMethod: 'MADA' });
      expect(payments.charges).toEqual([]);
    });

    it('is safe to call again for the same payment (return page reloaded)', async () => {
      payments.hosted.set('mys_1', paid());
      await pay.confirmHosted('member1', 'b1', 'mys_1');

      await expect(pay.confirmHosted('member1', 'b1', 'mys_1')).resolves.toMatchObject({
        status: 'ISSUED',
      });
    });

    it('declines a failed or unknown payment and keeps the booking unpaid', async () => {
      payments.hosted.set('mys_f', paid({ id: 'mys_f', status: 'failed' }));

      await expect(pay.confirmHosted('member1', 'b1', 'mys_f')).rejects.toBeInstanceOf(
        PaymentDeclinedError,
      );
      await expect(pay.confirmHosted('member1', 'b1', 'nope')).rejects.toBeInstanceOf(
        PaymentDeclinedError,
      );
      expect(bookings.rows[0]?.status).toBe('PENDING_PAYMENT');
    });

    it('refunds a paid payment made for another amount or booking', async () => {
      payments.hosted.set('mys_x', paid({ id: 'mys_x', amountMinor: 10_000 }));

      await expect(pay.confirmHosted('member1', 'b1', 'mys_x')).rejects.toBeInstanceOf(
        PaymentDeclinedError,
      );
      expect(payments.refunds).toEqual([{ paymentRef: 'mys_x', amount: 100 }]);
    });
  });
});
