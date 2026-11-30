import { type BookingStatus } from './booking-status';
import { type PaymentMethod } from './payment-method';

export interface BookingPlaceView {
  readonly gymId: string;
  readonly branchId: string;
  readonly district: string;
  readonly gymNameEn: string;
  readonly gymNameAr: string;
}

/** What the member sees (Code screen, Account → Bookings). */
export interface MemberBookingView {
  readonly id: string;
  readonly code: string;
  /** Content for the QR image; the front desk scanner fills the code field with it. */
  readonly qrPayload: string;
  readonly status: BookingStatus;
  readonly lockedPrice: number;
  readonly joiningFee: number;
  /** Coupon discount in whole SAR (0 when none). */
  readonly discount: number;
  readonly couponCode: string | null;
  /** What the member pays in the app: locked price − discount + joining fee. */
  readonly totalAmount: number;
  readonly offerApplied: boolean;
  readonly planId: string;
  readonly planMonths: number;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly confirmedAt: Date | null;
  readonly paidAt: Date | null;
  readonly paymentMethod: PaymentMethod | null;
  readonly refundedAt: Date | null;
  readonly place: BookingPlaceView;
}

/** What the front desk sees after entering a code. Phone is masked (PDPL). */
export interface StaffBookingView {
  readonly id: string;
  readonly code: string;
  readonly status: BookingStatus;
  readonly lockedPrice: number;
  readonly planMonths: number;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly confirmedAt: Date | null;
  /** Paid in the app (nothing to collect at the desk); null while unpaid. */
  readonly paidAmount: number | null;
  readonly paidAt: Date | null;
  readonly memberFirstName: string | null;
  readonly memberMaskedPhone: string | null;
  readonly place: BookingPlaceView;
}
