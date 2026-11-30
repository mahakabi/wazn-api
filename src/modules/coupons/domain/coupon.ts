export type CouponKind = 'PERCENT' | 'AMOUNT';

export const MAX_PERCENT = 90;
const CODE_SHAPE = /^[A-Z0-9]{3,20}$/;

/** A gym's discount code. `value` is a percent (1–90) or whole SAR. */
export interface Coupon {
  readonly id: string;
  readonly gymId: string;
  readonly code: string;
  readonly kind: CouponKind;
  readonly value: number;
  readonly maxRedemptions: number | null;
  readonly redemptions: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly active: boolean;
}

export type CouponProblem = 'NOT_FOUND' | 'INACTIVE' | 'NOT_STARTED' | 'EXPIRED' | 'EXHAUSTED';

/** Codes are case-insensitive for members: "summer25" finds SUMMER25. */
export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidCouponCode(code: string): boolean {
  return CODE_SHAPE.test(code);
}

/** Why the coupon can't be used right now, or null when it can. */
export function couponProblem(coupon: Coupon | null, now: Date): CouponProblem | null {
  if (coupon === null) return 'NOT_FOUND';
  if (!coupon.active) return 'INACTIVE';
  if (now.getTime() < coupon.startsAt.getTime()) return 'NOT_STARTED';
  if (now.getTime() >= coupon.endsAt.getTime()) return 'EXPIRED';
  if (coupon.maxRedemptions !== null && coupon.redemptions >= coupon.maxRedemptions) {
    return 'EXHAUSTED';
  }
  return null;
}

/** Whole SAR off [price]; percent rounds down, and the discount never exceeds the price. */
export function couponDiscount(coupon: Pick<Coupon, 'kind' | 'value'>, price: number): number {
  const raw = coupon.kind === 'PERCENT' ? Math.floor((price * coupon.value) / 100) : coupon.value;
  return Math.max(0, Math.min(raw, price));
}

export type CouponStatus = 'ACTIVE' | 'SCHEDULED' | 'EXPIRED' | 'EXHAUSTED' | 'PAUSED';

/** The label the portal shows. */
export function couponStatus(coupon: Coupon, now: Date): CouponStatus {
  switch (couponProblem(coupon, now)) {
    case null:
      return 'ACTIVE';
    case 'NOT_STARTED':
      return coupon.active ? 'SCHEDULED' : 'PAUSED';
    case 'EXPIRED':
      return 'EXPIRED';
    case 'EXHAUSTED':
      return 'EXHAUSTED';
    default:
      return 'PAUSED';
  }
}
