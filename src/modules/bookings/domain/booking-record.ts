import { type BookingStatus } from './booking-status';
import { type PaymentMethod } from './payment-method';

export interface BookingPlace {
  readonly branchId: string;
  readonly district: string;
  readonly gymId: string;
  readonly gymNameEn: string;
  readonly gymNameAr: string;
}

export interface BookingRecord {
  readonly id: string;
  readonly code: string;
  readonly userId: string;
  readonly planId: string;
  readonly planMonths: number;
  readonly offerId: string | null;
  readonly lockedPrice: number;
  /** Locked with the price; charged together in the app. */
  readonly joiningFee: number;
  /** Gym coupon applied before payment; [discount] is whole SAR off the locked price. */
  readonly couponId: string | null;
  readonly couponCode: string | null;
  readonly discount: number;
  readonly status: BookingStatus;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly confirmedAt: Date | null;
  readonly paidAt: Date | null;
  readonly paymentMethod: PaymentMethod | null;
  readonly paymentRef: string | null;
  readonly refundedAt: Date | null;
  readonly place: BookingPlace;
}

/** What the front desk needs: the booking, who it is for, and how to charge commission. */
export interface StaffBookingRecord extends BookingRecord {
  readonly memberFirstName: string | null;
  readonly memberPhone: string | null;
  /** Gym override; null means use the default setting. */
  readonly gymCommissionRate: string | null;
}

/** Created PENDING_PAYMENT; [expiresAt] is the end of the payment window. */
export interface NewBooking {
  readonly code: string;
  readonly userId: string;
  readonly planId: string;
  readonly offerId: string | null;
  readonly lockedPrice: number;
  readonly joiningFee: number;
  readonly expiresAt: Date;
}

/** A successful charge: the booking becomes ISSUED and its code valid until [validUntil]. */
export interface PaymentCapture {
  readonly bookingId: string;
  readonly method: PaymentMethod;
  readonly reference: string;
  readonly at: Date;
  readonly validUntil: Date;
}

/** A paid booking that expired unused and must be refunded. */
export interface PendingRefund {
  readonly bookingId: string;
  readonly paymentRef: string;
  readonly amount: number;
}

interface PricedBooking {
  readonly lockedPrice: number;
  readonly joiningFee: number;
  readonly discount: number;
}

/** The membership price after the coupon: what commission is charged on. */
export function netPrice(booking: Omit<PricedBooking, 'joiningFee'>): number {
  return booking.lockedPrice - booking.discount;
}

/** What the member is charged: the price after the coupon plus the joining fee. */
export function amountDue(booking: PricedBooking): number {
  return netPrice(booking) + booking.joiningFee;
}

/** A coupon put on (or taken off, with null) an unpaid booking. */
export interface CouponChange {
  readonly bookingId: string;
  readonly couponId: string | null;
  readonly discount: number;
  readonly at: Date;
}

export interface Confirmation {
  readonly bookingId: string;
  readonly staffId: string;
  readonly commission: string;
  readonly at: Date;
}
