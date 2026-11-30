import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { BookingStatus, type Prisma } from '../../../generated/prisma/client';
import { type TopPost } from '../domain/portal-views';
import {
  type BookingFact,
  type DailyCounter,
  type PortalBookingRecord,
  type PortalScope,
  type PortalStatsReader,
} from '../domain/ports/portal-stats-reader';

function bookingScope(scope: PortalScope): Prisma.BookingWhereInput {
  return {
    plan: {
      branch: { gymId: scope.gymId, ...(scope.branchId === null ? {} : { id: scope.branchId }) },
    },
  };
}

@Injectable()
export class PrismaPortalStatsReader implements PortalStatsReader {
  constructor(private readonly prisma: PrismaService) {}

  followerCount(gymId: string): Promise<number> {
    return this.prisma.gymFollow.count({ where: { gymId } });
  }

  followersSince(gymId: string, since: Date): Promise<number> {
    return this.prisma.gymFollow.count({ where: { gymId, createdAt: { gte: since } } });
  }

  dailyCounters(gymId: string, fromDay: Date): Promise<DailyCounter[]> {
    return this.prisma.gymDailyStat.findMany({
      where: { gymId, day: { gte: fromDay } },
      select: { day: true, profileViews: true, postViews: true },
    });
  }

  async bookingFacts(scope: PortalScope, since: Date): Promise<BookingFact[]> {
    const rows = await this.prisma.booking.findMany({
      where: {
        ...bookingScope(scope),
        paidAt: { not: null },
        OR: [{ paidAt: { gte: since } }, { confirmedAt: { gte: since } }],
      },
      select: {
        status: true,
        paidAt: true,
        confirmedAt: true,
        lockedPrice: true,
        joiningFee: true,
        discount: true,
        commission: true,
      },
    });
    return rows.flatMap((row) =>
      row.paidAt === null
        ? []
        : [
            {
              status: row.status,
              paidAt: row.paidAt,
              confirmedAt: row.confirmedAt,
              totalAmount: row.lockedPrice - row.discount + row.joiningFee,
              commission: row.commission?.toFixed(2) ?? null,
            },
          ],
    );
  }

  async topPosts(gymId: string, limit: number): Promise<TopPost[]> {
    const rows = await this.prisma.gymPost.findMany({
      where: { gymId },
      orderBy: { views: 'desc' },
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      previewUrl: row.thumbnailUrl ?? row.mediaUrl,
      captionEn: row.captionEn,
      views: row.views,
    }));
  }

  async bookings(
    scope: PortalScope,
    filter: { readonly statuses: readonly BookingStatus[] | null; readonly limit: number },
  ): Promise<PortalBookingRecord[]> {
    const rows = await this.prisma.booking.findMany({
      where: {
        ...bookingScope(scope),
        status:
          filter.statuses === null
            ? { not: BookingStatus.PENDING_PAYMENT }
            : { in: [...filter.statuses] },
      },
      orderBy: { createdAt: 'desc' },
      take: filter.limit,
      include: {
        user: { select: { name: true, phone: true } },
        plan: { select: { months: true, branch: { select: { district: true } } } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      status: row.status,
      planMonths: row.plan.months,
      totalAmount: row.lockedPrice - row.discount + row.joiningFee,
      branchDistrict: row.plan.branch.district,
      memberFirstName: row.user.name,
      memberPhone: row.user.phone,
      createdAt: row.createdAt,
      paidAt: row.paidAt,
      confirmedAt: row.confirmedAt,
      expiresAt: row.expiresAt,
    }));
  }
}
