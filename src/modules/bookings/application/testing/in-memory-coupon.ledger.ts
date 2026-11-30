import { type Coupon, couponProblem } from '../../../coupons/domain/coupon';
import { type CouponLedger } from '../../domain/ports/coupon-ledger';

export class InMemoryCouponLedger implements CouponLedger {
  constructor(public coupons: Coupon[] = []) {}

  findForGym(gymId: string, code: string): Promise<Coupon | null> {
    return Promise.resolve(this.coupons.find((c) => c.gymId === gymId && c.code === code) ?? null);
  }

  findById(couponId: string): Promise<Coupon | null> {
    return Promise.resolve(this.coupons.find((c) => c.id === couponId) ?? null);
  }

  redeem(couponId: string, now: Date): Promise<boolean> {
    const index = this.coupons.findIndex((c) => c.id === couponId);
    const coupon = this.coupons[index];
    if (coupon === undefined || couponProblem(coupon, now) !== null) return Promise.resolve(false);
    this.coupons[index] = { ...coupon, redemptions: coupon.redemptions + 1 };
    return Promise.resolve(true);
  }

  release(couponId: string): Promise<void> {
    const index = this.coupons.findIndex((c) => c.id === couponId);
    const coupon = this.coupons[index];
    if (coupon !== undefined && coupon.redemptions > 0) {
      this.coupons[index] = { ...coupon, redemptions: coupon.redemptions - 1 };
    }
    return Promise.resolve();
  }
}
