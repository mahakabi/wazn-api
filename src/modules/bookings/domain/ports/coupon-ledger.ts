import { type Coupon } from '../../../coupons/domain/coupon';

/** The bookings side of gym coupons: look one up, count a use, give a use back. */
export interface CouponLedger {
  findForGym(gymId: string, code: string): Promise<Coupon | null>;
  findById(couponId: string): Promise<Coupon | null>;
  /** Counts one use if the coupon is still usable at [now]. False when it no longer is. */
  redeem(couponId: string, now: Date): Promise<boolean>;
  /** Undo a [redeem] (the charge failed, or the paid booking was refunded). */
  release(couponId: string): Promise<void>;
}

export const COUPON_LEDGER = Symbol('COUPON_LEDGER');
