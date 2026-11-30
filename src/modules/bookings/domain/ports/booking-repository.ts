import {
  type BookingRecord,
  type Confirmation,
  type CouponChange,
  type NewBooking,
  type PaymentCapture,
  type PendingRefund,
  type StaffBookingRecord,
} from '../booking-record';

export type CreateBookingResult =
  { readonly created: BookingRecord } | { readonly codeTaken: true };

export interface ExpiryResult {
  readonly expired: number;
  /** Paid bookings that expired unused: the caller refunds them. */
  readonly refunds: readonly PendingRefund[];
}

export interface BookingRepository {
  /** Creates a PENDING_PAYMENT booking. Reports a code collision instead of throwing. */
  create(booking: NewBooking): Promise<CreateBookingResult>;
  /** A PENDING_PAYMENT or ISSUED booking for the plan that hasn't expired. */
  findActive(userId: string, planId: string, now: Date): Promise<BookingRecord | null>;
  listForUser(userId: string): Promise<BookingRecord[]>;
  findForUser(bookingId: string, userId: string): Promise<BookingRecord | null>;
  findByCode(code: string): Promise<StaffBookingRecord | null>;
  /** Paid (ISSUED), unexpired bookings of the member with this E.164 phone, newest first. */
  findPaidByPhone(phone: string, now: Date): Promise<StaffBookingRecord[]>;
  /** PENDING_PAYMENT (unexpired) → ISSUED. False if it changed in between. */
  markPaid(capture: PaymentCapture): Promise<boolean>;
  /** Sets or clears the coupon on a PENDING_PAYMENT, unexpired booking. */
  setCoupon(change: CouponChange): Promise<boolean>;
  /**
   * PENDING_PAYMENT or ISSUED (unexpired) → CANCELLED; [refundedAt] is set when the booking
   * was paid. False if it changed in between.
   */
  cancel(bookingId: string, now: Date, refundedAt: Date | null): Promise<boolean>;
  /** Only an ISSUED, unexpired booking can be confirmed. */
  confirm(confirmation: Confirmation): Promise<boolean>;
  /** Expires overdue bookings; paid ones are marked refunded and returned for refunding. */
  expireOverdue(now: Date): Promise<ExpiryResult>;
}

export const BOOKING_REPOSITORY = Symbol('BOOKING_REPOSITORY');
