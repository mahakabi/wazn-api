import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { type Coupon as CouponRow } from '../../../generated/prisma/client';
import { type Coupon } from '../../coupons/domain/coupon';
import { type CouponLedger } from '../domain/ports/coupon-ledger';

export function toCoupon(row: CouponRow): Coupon {
  return {
    id: row.id,
    gymId: row.gymId,
    code: row.code,
    kind: row.kind,
    value: row.value,
    maxRedemptions: row.maxRedemptions,
    redemptions: row.redemptions,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    active: row.active,
  };
}

@Injectable()
export class PrismaCouponLedger implements CouponLedger {
  constructor(private readonly prisma: PrismaService) {}

  async findForGym(gymId: string, code: string): Promise<Coupon | null> {
    const row = await this.prisma.coupon.findUnique({ where: { gymId_code: { gymId, code } } });
    return row ? toCoupon(row) : null;
  }

  async findById(couponId: string): Promise<Coupon | null> {
    const row = await this.prisma.coupon.findUnique({ where: { id: couponId } });
    return row ? toCoupon(row) : null;
  }

  async redeem(couponId: string, now: Date): Promise<boolean> {
    // One conditional statement, so the last use can't be taken twice.
    const count = await this.prisma.$executeRaw`
      UPDATE coupons SET redemptions = redemptions + 1
      WHERE id = ${couponId} AND active
        AND starts_at <= ${now} AND ends_at > ${now}
        AND (max_redemptions IS NULL OR redemptions < max_redemptions)`;
    return count === 1;
  }

  async release(couponId: string): Promise<void> {
    await this.prisma.coupon.updateMany({
      where: { id: couponId, redemptions: { gt: 0 } },
      data: { redemptions: { decrement: 1 } },
    });
  }
}
