import { type CouponKind } from '../../../coupons/domain/coupon';
import { type GymPlan } from '../suggestions';

export interface IntakeGym {
  readonly gymId: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly plans: readonly GymPlan[];
}

export interface QueuedOffer {
  readonly planId: string;
  readonly title: string;
  readonly price: number;
  readonly wasPrice: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly source: string;
  readonly confidence: 'high' | 'low';
}

export interface PausedCoupon {
  readonly gymId: string;
  readonly code: string;
  readonly kind: CouponKind;
  readonly value: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

export interface IntakeStore {
  gym(gymId: string): Promise<IntakeGym | null>;
  plan(planId: string): Promise<(GymPlan & { readonly gymId: string }) | null>;
  /** Always PENDING_REVIEW: it goes to the offer review queue. */
  queueOffer(offer: QueuedOffer): Promise<string>;
  /** Always inactive; null when the gym already has this code. */
  addPausedCoupon(coupon: PausedCoupon): Promise<string | null>;
}

export const INTAKE_STORE = Symbol('INTAKE_STORE');
