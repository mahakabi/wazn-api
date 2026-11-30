import {
  type BookingPlace,
  type BookingRecord,
  type Confirmation,
  type CouponChange,
  type NewBooking,
  type PaymentCapture,
  type StaffBookingRecord,
  amountDue,
} from '../../domain/booking-record';
import { type BookingStatus } from '../../domain/booking-status';
import {
  type BookingRepository,
  type CreateBookingResult,
  type ExpiryResult,
} from '../../domain/ports/booking-repository';

interface Row extends StaffBookingRecord {
  commission: string | null;
  confirmedBy: string | null;
}

const OPEN: readonly BookingStatus[] = ['PENDING_PAYMENT', 'ISSUED'];

export class InMemoryBookingRepository implements BookingRepository {
  readonly rows: Row[] = [];
  takenCodes = new Set<string>();

  constructor(
    private readonly place: BookingPlace,
    private readonly member: { name: string | null; phone: string | null },
    private readonly gymCommissionRate: string | null = null,
  ) {}

  create(booking: NewBooking): Promise<CreateBookingResult> {
    if (this.takenCodes.has(booking.code) || this.rows.some((row) => row.code === booking.code)) {
      return Promise.resolve({ codeTaken: true });
    }
    const row: Row = {
      ...booking,
      id: `b${this.rows.length + 1}`,
      planMonths: 3,
      couponId: null,
      couponCode: null,
      discount: 0,
      status: 'PENDING_PAYMENT',
      createdAt: new Date(),
      confirmedAt: null,
      paidAt: null,
      paymentMethod: null,
      paymentRef: null,
      refundedAt: null,
      place: this.place,
      memberFirstName: this.member.name,
      memberPhone: this.member.phone,
      gymCommissionRate: this.gymCommissionRate,
      commission: null,
      confirmedBy: null,
    };
    this.rows.push(row);
    return Promise.resolve({ created: row });
  }

  findActive(userId: string, planId: string, now: Date): Promise<BookingRecord | null> {
    const row = this.rows.find(
      (candidate) =>
        candidate.userId === userId &&
        candidate.planId === planId &&
        OPEN.includes(candidate.status) &&
        candidate.expiresAt > now,
    );
    return Promise.resolve(row ?? null);
  }

  listForUser(userId: string): Promise<BookingRecord[]> {
    return Promise.resolve(this.rows.filter((row) => row.userId === userId));
  }

  findForUser(bookingId: string, userId: string): Promise<BookingRecord | null> {
    return Promise.resolve(
      this.rows.find((row) => row.id === bookingId && row.userId === userId) ?? null,
    );
  }

  findByCode(code: string): Promise<StaffBookingRecord | null> {
    return Promise.resolve(this.rows.find((row) => row.code === code) ?? null);
  }

  findPaidByPhone(phone: string, now: Date): Promise<StaffBookingRecord[]> {
    return Promise.resolve(
      this.rows.filter(
        (row) =>
          row.memberPhone === phone &&
          row.status === 'ISSUED' &&
          row.expiresAt.getTime() > now.getTime(),
      ),
    );
  }

  markPaid(capture: PaymentCapture): Promise<boolean> {
    return Promise.resolve(
      this.transition(capture.bookingId, capture.at, ['PENDING_PAYMENT'], {
        status: 'ISSUED',
        paidAt: capture.at,
        paymentMethod: capture.method,
        paymentRef: capture.reference,
        expiresAt: capture.validUntil,
      }),
    );
  }

  /** Coupon codes by id, so views show the code the member typed. */
  readonly couponCodes = new Map<string, string>();

  setCoupon(change: CouponChange): Promise<boolean> {
    return Promise.resolve(
      this.transition(change.bookingId, change.at, ['PENDING_PAYMENT'], {
        couponId: change.couponId,
        couponCode:
          change.couponId === null ? null : (this.couponCodes.get(change.couponId) ?? null),
        discount: change.discount,
      }),
    );
  }

  cancel(bookingId: string, now: Date, refundedAt: Date | null): Promise<boolean> {
    return Promise.resolve(
      this.transition(bookingId, now, OPEN, { status: 'CANCELLED', refundedAt }),
    );
  }

  confirm(confirmation: Confirmation): Promise<boolean> {
    return Promise.resolve(
      this.transition(confirmation.bookingId, confirmation.at, ['ISSUED'], {
        status: 'CONFIRMED',
        confirmedAt: confirmation.at,
        confirmedBy: confirmation.staffId,
        commission: confirmation.commission,
      }),
    );
  }

  expireOverdue(now: Date): Promise<ExpiryResult> {
    let expired = 0;
    const refunds: { bookingId: string; paymentRef: string; amount: number }[] = [];
    this.rows.forEach((row, index) => {
      if (!OPEN.includes(row.status) || row.expiresAt > now) return;
      const paymentRef = row.status === 'ISSUED' ? row.paymentRef : null;
      this.rows[index] = {
        ...row,
        status: 'EXPIRED',
        refundedAt: paymentRef === null ? null : now,
      };
      if (paymentRef !== null) {
        refunds.push({ bookingId: row.id, paymentRef, amount: amountDue(row) });
      }
      expired += 1;
    });
    return Promise.resolve({ expired, refunds });
  }

  private transition(
    id: string,
    now: Date,
    from: readonly BookingStatus[],
    changes: Partial<Row>,
  ): boolean {
    const index = this.rows.findIndex(
      (row) => row.id === id && from.includes(row.status) && row.expiresAt > now,
    );
    const row = this.rows[index];
    if (row === undefined) return false;
    this.rows[index] = { ...row, ...changes };
    return true;
  }
}
