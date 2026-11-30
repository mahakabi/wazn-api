import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { BookingStatus, OfferStatus, Prisma, Role } from '../../../generated/prisma/client';
import { type StoredOfferStatus } from '../../offers/domain/offer';
import { statementTotals } from '../../payouts/domain/statement';
import {
  type AdminBooking,
  type AdminGym,
  type AdminInvoice,
  type AdminPartnerRequest,
  type AdminReport,
  type GymStatus,
  type PartnerRequestStatus,
} from '../domain/admin-views';
import {
  type AdminStore,
  type NewBranch,
  type NewPartnerGym,
  type OfferRecord,
  type OverviewCounts,
  type PlanRecord,
  type UnbilledBooking,
} from '../domain/ports/admin-store';

const PAID = [
  BookingStatus.ISSUED,
  BookingStatus.CONFIRMED,
  BookingStatus.EXPIRED,
  BookingStatus.CANCELLED,
];

const offerInclude = {
  plan: {
    select: {
      months: true,
      price: true,
      branch: { select: { district: true, gym: { select: { id: true, nameEn: true } } } },
    },
  },
} satisfies Prisma.OfferInclude;

function toOfferRecord(row: Prisma.OfferGetPayload<{ include: typeof offerInclude }>): OfferRecord {
  return {
    id: row.id,
    planId: row.planId,
    gymId: row.plan.branch.gym.id,
    gymNameEn: row.plan.branch.gym.nameEn,
    branchDistrict: row.plan.branch.district,
    planMonths: row.plan.months,
    planPrice: row.plan.price,
    title: row.title,
    price: row.price,
    wasPrice: row.wasPrice,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: row.status,
    source: row.source,
    createdAt: row.createdAt,
  };
}

function toRequest(row: Prisma.PartnerRequestGetPayload<object>): AdminPartnerRequest {
  return { ...row, status: row.status };
}

@Injectable()
export class PrismaAdminStore implements AdminStore {
  constructor(private readonly prisma: PrismaService) {}

  async overview(since: Date, staleBefore: Date): Promise<OverviewCounts & { stalePlans: number }> {
    const [gymGroups, newRequests, toReview, openReports, dueInvoices, stale, paid, confirmed] =
      await Promise.all([
        this.prisma.gym.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.partnerRequest.count({ where: { status: 'NEW' } }),
        this.prisma.offer.count({ where: { status: OfferStatus.PENDING_REVIEW } }),
        this.prisma.report.count({ where: { resolved: false } }),
        this.prisma.invoice.count({ where: { status: 'DUE' } }),
        this.prisma.plan.count({
          where: { verifiedAt: { lt: staleBefore }, branch: { gym: { status: 'PARTNER' } } },
        }),
        this.prisma.booking.findMany({
          where: { paidAt: { gte: since }, status: { in: PAID } },
          select: { lockedPrice: true, discount: true, joiningFee: true, refundedAt: true },
        }),
        this.prisma.booking.findMany({
          where: { status: BookingStatus.CONFIRMED, confirmedAt: { gte: since } },
          select: { commission: true },
        }),
      ]);
    const count = (status: GymStatus): number =>
      gymGroups.find((group) => group.status === status)?._count._all ?? 0;
    return {
      gyms: { partner: count('PARTNER'), listed: count('LISTED'), draft: count('DRAFT') },
      newPartnerRequests: newRequests,
      offersToReview: toReview,
      openReports,
      dueInvoices,
      stalePlans: stale,
      bookings: paid.length,
      checkIns: confirmed.length,
      // Refunded money isn't revenue.
      gmv: paid
        .filter((row) => row.refundedAt === null)
        .reduce((sum, row) => sum + row.lockedPrice - row.discount + row.joiningFee, 0),
      commissions: confirmed.map((row) => row.commission?.toFixed(2) ?? '0.00'),
    };
  }

  async partnerRequests(status: PartnerRequestStatus | null): Promise<AdminPartnerRequest[]> {
    const rows = await this.prisma.partnerRequest.findMany({
      where: status === null ? {} : { status: status },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return rows.map(toRequest);
  }

  async partnerRequest(id: string): Promise<AdminPartnerRequest | null> {
    const row = await this.prisma.partnerRequest.findUnique({ where: { id } });
    return row ? toRequest(row) : null;
  }

  async setPartnerRequestStatus(id: string, status: PartnerRequestStatus): Promise<void> {
    await this.prisma.partnerRequest.update({ where: { id }, data: { status } });
  }

  async emailTaken(email: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email } })) > 0;
  }

  async createPartnerGym(input: NewPartnerGym): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const gym = await tx.gym.create({
        data: {
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          status: 'PARTNER',
          commissionRate:
            input.commissionRate === null ? null : new Prisma.Decimal(input.commissionRate),
        },
      });
      const owner = await tx.user.create({
        data: { email: input.ownerEmail, name: input.ownerName, role: Role.GYM_STAFF },
      });
      await tx.staff.create({ data: { userId: owner.id, gymId: gym.id, role: 'OWNER' } });
      await tx.partnerRequest.update({
        where: { id: input.requestId },
        data: { status: 'APPROVED', gymId: gym.id },
      });
      return gym.id;
    });
  }

  async gyms(staleBefore: Date): Promise<AdminGym[]> {
    const rows = await this.prisma.gym.findMany({
      orderBy: [{ status: 'desc' }, { nameEn: 'asc' }],
      include: {
        branches: { select: { city: true, plans: { select: { verifiedAt: true } } } },
        _count: { select: { staff: true, followers: true } },
      },
    });
    return rows.map((row) => {
      const plans = row.branches.flatMap((branch) => branch.plans);
      return {
        id: row.id,
        nameEn: row.nameEn,
        nameAr: row.nameAr,
        status: row.status,
        commissionRate: row.commissionRate?.toString() ?? null,
        logoUrl: row.logoUrl,
        cities: [...new Set(row.branches.map((branch) => branch.city))],
        branchCount: row.branches.length,
        planCount: plans.length,
        stalePlans: plans.filter((plan) => plan.verifiedAt < staleBefore).length,
        staffCount: row._count.staff,
        followers: row._count.followers,
        createdAt: row.createdAt,
      };
    });
  }

  async gymExists(gymId: string): Promise<boolean> {
    return (await this.prisma.gym.count({ where: { id: gymId } })) === 1;
  }

  async updateGym(
    gymId: string,
    changes: { readonly status?: GymStatus; readonly commissionRate?: string | null },
  ): Promise<void> {
    await this.prisma.gym.update({
      where: { id: gymId },
      data: {
        ...(changes.status === undefined ? {} : { status: changes.status }),
        ...(changes.commissionRate === undefined
          ? {}
          : {
              commissionRate:
                changes.commissionRate === null ? null : new Prisma.Decimal(changes.commissionRate),
            }),
      },
    });
  }

  async addBranch(branch: NewBranch): Promise<string> {
    return (await this.prisma.branch.create({ data: { ...branch, photos: [] } })).id;
  }

  async stalePlans(staleBefore: Date): Promise<PlanRecord[]> {
    const rows = await this.prisma.plan.findMany({
      where: { verifiedAt: { lt: staleBefore } },
      orderBy: { verifiedAt: 'asc' },
      take: 300,
      include: {
        branch: {
          select: { district: true, city: true, gym: { select: { id: true, nameEn: true } } },
        },
      },
    });
    return rows.map((row) => ({
      planId: row.id,
      gymId: row.branch.gym.id,
      gymNameEn: row.branch.gym.nameEn,
      branchDistrict: row.branch.district,
      city: row.branch.city,
      months: row.months,
      price: row.price,
      verifiedAt: row.verifiedAt,
    }));
  }

  async verifyPlan(planId: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.plan.updateMany({
      where: { id: planId },
      data: { verifiedAt: at },
    });
    return count === 1;
  }

  async offers(statuses: readonly StoredOfferStatus[]): Promise<OfferRecord[]> {
    const rows = await this.prisma.offer.findMany({
      where: { status: { in: [...statuses] } },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: offerInclude,
    });
    return rows.map(toOfferRecord);
  }

  async offer(offerId: string): Promise<OfferRecord | null> {
    const row = await this.prisma.offer.findUnique({
      where: { id: offerId },
      include: offerInclude,
    });
    return row ? toOfferRecord(row) : null;
  }

  async approvedOffersOfPlan(planId: string): Promise<OfferRecord[]> {
    const rows = await this.prisma.offer.findMany({
      where: { planId, status: { in: [OfferStatus.LIVE, OfferStatus.SCHEDULED] } },
      include: offerInclude,
    });
    return rows.map(toOfferRecord);
  }

  async reviewOffer(
    offerId: string,
    status: 'LIVE' | 'REJECTED',
    reviewer: string,
  ): Promise<boolean> {
    const { count } = await this.prisma.offer.updateMany({
      where: { id: offerId, status: OfferStatus.PENDING_REVIEW },
      data: { status, reviewedBy: reviewer },
    });
    return count === 1;
  }

  async bookings(filter: {
    readonly status: string | null;
    readonly gymId: string | null;
    readonly limit: number;
  }): Promise<AdminBooking[]> {
    const statuses = Object.values(BookingStatus) as string[];
    const rows = await this.prisma.booking.findMany({
      where: {
        ...(filter.status !== null && statuses.includes(filter.status)
          ? { status: filter.status as BookingStatus }
          : {}),
        ...(filter.gymId === null ? {} : { plan: { branch: { gymId: filter.gymId } } }),
      },
      orderBy: { createdAt: 'desc' },
      take: filter.limit,
      include: {
        user: { select: { email: true } },
        plan: {
          select: {
            months: true,
            branch: { select: { district: true, gym: { select: { nameEn: true } } } },
          },
        },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      status: row.status,
      gymNameEn: row.plan.branch.gym.nameEn,
      branchDistrict: row.plan.branch.district,
      planMonths: row.plan.months,
      lockedPrice: row.lockedPrice,
      discount: row.discount,
      totalAmount: row.lockedPrice - row.discount + row.joiningFee,
      commission: row.commission?.toFixed(2) ?? null,
      paymentMethod: row.paymentMethod,
      memberEmail: row.user.email,
      createdAt: row.createdAt,
      paidAt: row.paidAt,
      confirmedAt: row.confirmedAt,
      refundedAt: row.refundedAt,
    }));
  }

  async invoices(period: string | null): Promise<AdminInvoice[]> {
    const rows = await this.prisma.invoice.findMany({
      where: period === null ? {} : { period },
      orderBy: [{ period: 'desc' }, { total: 'desc' }],
      take: 500,
      include: { gym: { select: { nameEn: true } } },
    });
    return rows.map((row) => ({
      id: row.id,
      gymId: row.gymId,
      gymNameEn: row.gym.nameEn,
      period: row.period,
      bookingCount: row.bookingCount,
      sales: row.sales.toFixed(2),
      commission: row.commission.toFixed(2),
      payout: row.total.toFixed(2),
      status: row.status,
      dueAt: row.dueAt,
      paidAt: row.paidAt,
      paymentRef: row.paymentRef,
    }));
  }

  async invoiceExists(invoiceId: string): Promise<boolean> {
    return (await this.prisma.invoice.count({ where: { id: invoiceId } })) === 1;
  }

  async unbilledBookings(from: Date, to: Date): Promise<UnbilledBooking[]> {
    const rows = await this.prisma.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        invoiceId: null,
        confirmedAt: { gte: from, lt: to },
      },
      select: {
        id: true,
        lockedPrice: true,
        discount: true,
        joiningFee: true,
        commission: true,
        plan: { select: { branch: { select: { gymId: true } } } },
      },
    });
    return rows.map((row) => ({
      bookingId: row.id,
      gymId: row.plan.branch.gymId,
      paid: row.lockedPrice - row.discount + row.joiningFee,
      commission: row.commission?.toFixed(2) ?? '0.00',
    }));
  }

  async upsertInvoice(input: {
    readonly gymId: string;
    readonly period: string;
    readonly dueAt: Date;
    readonly bookingIds: readonly string[];
  }): Promise<'created' | 'updated' | 'skipped'> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findUnique({
        where: { gymId_period: { gymId: input.gymId, period: input.period } },
      });
      if (existing?.status === 'PAID') return 'skipped';
      const invoice =
        existing ??
        (await tx.invoice.create({
          data: { gymId: input.gymId, period: input.period, total: 0, dueAt: input.dueAt },
        }));
      await tx.booking.updateMany({
        where: { id: { in: [...input.bookingIds] }, invoiceId: null },
        data: { invoiceId: invoice.id },
      });
      const lines = await tx.booking.findMany({
        where: { invoiceId: invoice.id },
        select: { lockedPrice: true, discount: true, joiningFee: true, commission: true },
      });
      const totals = statementTotals(
        lines.map((row) => ({
          paid: row.lockedPrice - row.discount + row.joiningFee,
          commission: row.commission?.toFixed(2) ?? '0.00',
        })),
      );
      await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          bookingCount: totals.bookingCount,
          sales: new Prisma.Decimal(totals.sales),
          commission: new Prisma.Decimal(totals.commission),
          total: new Prisma.Decimal(totals.payout),
        },
      });
      return existing === null ? 'created' : 'updated';
    });
  }

  async markInvoicePaid(invoiceId: string, reference: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.invoice.updateMany({
      where: { id: invoiceId },
      data: { status: 'PAID', paidAt: at, paymentRef: reference },
    });
    return count === 1;
  }

  async reports(resolved: boolean): Promise<AdminReport[]> {
    const rows = await this.prisma.report.findMany({
      where: { resolved },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        branch: { select: { district: true, gym: { select: { nameEn: true } } } },
        user: { select: { email: true } },
        booking: { select: { code: true } },
      },
    });
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      details: row.details,
      gymNameEn: row.branch.gym.nameEn,
      branchId: row.branchId,
      branchDistrict: row.branch.district,
      reporterEmail: row.user?.email ?? null,
      bookingCode: row.booking?.code ?? null,
      resolved: row.resolved,
      resolvedAt: row.resolvedAt,
      createdAt: row.createdAt,
    }));
  }

  async resolveReport(reportId: string, at: Date): Promise<boolean> {
    const { count } = await this.prisma.report.updateMany({
      where: { id: reportId },
      data: { resolved: true, resolvedAt: at },
    });
    return count === 1;
  }

  async settings(): Promise<ReadonlyMap<string, string>> {
    const rows = await this.prisma.setting.findMany();
    return new Map(rows.map((row) => [row.key, row.value]));
  }

  async saveSettings(values: ReadonlyMap<string, string>): Promise<void> {
    await this.prisma.$transaction(
      [...values].map(([key, value]) =>
        this.prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } }),
      ),
    );
  }
}
