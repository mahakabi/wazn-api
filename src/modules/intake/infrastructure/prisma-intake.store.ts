import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { Prisma } from '../../../generated/prisma/client';
import {
  type IntakeGym,
  type IntakeStore,
  type PausedCoupon,
  type QueuedOffer,
} from '../domain/ports/intake-store';
import { type GymPlan } from '../domain/suggestions';

@Injectable()
export class PrismaIntakeStore implements IntakeStore {
  constructor(private readonly prisma: PrismaService) {}

  async gym(gymId: string): Promise<IntakeGym | null> {
    const row = await this.prisma.gym.findUnique({
      where: { id: gymId },
      select: {
        id: true,
        nameEn: true,
        nameAr: true,
        branches: {
          orderBy: { district: 'asc' },
          select: {
            district: true,
            plans: { orderBy: { months: 'asc' }, select: { id: true, months: true, price: true } },
          },
        },
      },
    });
    if (row === null) return null;
    const plans: GymPlan[] = row.branches.flatMap((branch) =>
      branch.plans.map((plan) => ({
        planId: plan.id,
        months: plan.months,
        price: plan.price,
        branchDistrict: branch.district,
      })),
    );
    return { gymId: row.id, nameEn: row.nameEn, nameAr: row.nameAr, plans };
  }

  async plan(planId: string): Promise<(GymPlan & { gymId: string }) | null> {
    const row = await this.prisma.plan.findUnique({
      where: { id: planId },
      select: {
        id: true,
        months: true,
        price: true,
        branch: { select: { district: true, gymId: true } },
      },
    });
    return row === null
      ? null
      : {
          planId: row.id,
          months: row.months,
          price: row.price,
          branchDistrict: row.branch.district,
          gymId: row.branch.gymId,
        };
  }

  async queueOffer(offer: QueuedOffer): Promise<string> {
    const row = await this.prisma.offer.create({
      data: { ...offer, status: 'PENDING_REVIEW' },
    });
    return row.id;
  }

  async addPausedCoupon(coupon: PausedCoupon): Promise<string | null> {
    try {
      const row = await this.prisma.coupon.create({
        data: { ...coupon, maxRedemptions: null, active: false },
      });
      return row.id;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return null;
      }
      throw error;
    }
  }
}
