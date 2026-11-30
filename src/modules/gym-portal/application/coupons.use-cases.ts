import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import {
  type CouponKind,
  couponStatus,
  isValidCouponCode,
  MAX_PERCENT,
  normalizeCouponCode,
} from '../../coupons/domain/coupon';
import { type PortalCoupon } from '../domain/business-views';
import {
  CouponCodeTakenError,
  CouponNotFoundError,
  CouponTermsInvalidError,
} from '../domain/errors/business.errors';
import {
  type CouponWithUsage,
  PORTAL_COUPON_STORE,
  type PortalCouponStore,
} from '../domain/ports/portal-business-store';
import { PortalAccess } from './portal-access';

function toPortalCoupon(coupon: CouponWithUsage, now: Date): PortalCoupon {
  return {
    id: coupon.id,
    code: coupon.code,
    kind: coupon.kind,
    value: coupon.value,
    maxRedemptions: coupon.maxRedemptions,
    redemptions: coupon.redemptions,
    startsAt: coupon.startsAt,
    endsAt: coupon.endsAt,
    active: coupon.active,
    status: couponStatus(coupon, now),
    discountGiven: coupon.discountGiven,
    createdAt: coupon.createdAt,
  };
}

@Injectable()
export class ListCouponsUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_COUPON_STORE) private readonly store: PortalCouponStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string): Promise<PortalCoupon[]> {
    const access = await this.access.require(userId, 'MANAGE_COUPONS');
    const now = this.clock.now();
    return (await this.store.list(access.gymId)).map((coupon) => toPortalCoupon(coupon, now));
  }
}

export interface CouponInput {
  readonly code: string;
  readonly kind: CouponKind;
  readonly value: number;
  readonly maxRedemptions: number | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/** Coupons are the gym's own discount: they go live without review, and the gym bears them. */
@Injectable()
export class CreateCouponUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_COUPON_STORE) private readonly store: PortalCouponStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, input: CouponInput): Promise<PortalCoupon> {
    const access = await this.access.require(userId, 'MANAGE_COUPONS');
    const code = normalizeCouponCode(input.code);
    if (!isValidCouponCode(code)) throw new CouponTermsInvalidError('CODE_FORMAT');
    if (input.kind === 'PERCENT' && (input.value < 1 || input.value > MAX_PERCENT)) {
      throw new CouponTermsInvalidError('PERCENT_RANGE');
    }
    if (input.endsAt.getTime() <= input.startsAt.getTime()) {
      throw new CouponTermsInvalidError('ENDS_BEFORE_START');
    }
    const id = await this.store.create({ ...input, code, gymId: access.gymId });
    if (id === null) throw new CouponCodeTakenError();
    const now = this.clock.now();
    return toPortalCoupon(
      {
        ...input,
        id,
        code,
        gymId: access.gymId,
        redemptions: 0,
        active: true,
        discountGiven: 0,
        bookingCount: 0,
        createdAt: now,
      },
      now,
    );
  }
}

@Injectable()
export class SetCouponActiveUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_COUPON_STORE) private readonly store: PortalCouponStore,
  ) {}

  async execute(userId: string, couponId: string, active: boolean): Promise<void> {
    const access = await this.access.require(userId, 'MANAGE_COUPONS');
    if ((await this.store.find(access.gymId, couponId)) === null) throw new CouponNotFoundError();
    await this.store.setActive(couponId, active);
  }
}

/** An unused coupon is deleted; one that bookings used is paused instead, to keep history. */
@Injectable()
export class DeleteCouponUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_COUPON_STORE) private readonly store: PortalCouponStore,
  ) {}

  async execute(userId: string, couponId: string): Promise<void> {
    const access = await this.access.require(userId, 'MANAGE_COUPONS');
    const coupon = await this.store.find(access.gymId, couponId);
    if (coupon === null) throw new CouponNotFoundError();
    if (coupon.bookingCount === 0) await this.store.delete(couponId);
    else await this.store.setActive(couponId, false);
  }
}
