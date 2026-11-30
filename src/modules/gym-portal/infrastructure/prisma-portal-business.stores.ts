import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { BookingStatus, Prisma, Role, type StaffRole } from '../../../generated/prisma/client';
import { toCoupon } from '../../bookings/infrastructure/prisma-coupon.ledger';
import { type StatementLine } from '../../payouts/domain/statement';
import { type InvoiceLine } from '../domain/business-views';
import {
  type BranchRow,
  type CouponWithUsage,
  type ExistingUser,
  type InvoiceRow,
  type NewCoupon,
  type NewOffer,
  type OfferRow,
  type PlanRow,
  type PlanTerms,
  type PortalCouponStore,
  type PortalPayoutReader,
  type PortalPricingStore,
  type PortalStaffStore,
  type StaffRow,
} from '../domain/ports/portal-business-store';
import { type PortalScope } from '../domain/ports/portal-stats-reader';

const UNIQUE_VIOLATION = 'P2002';

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

function branchWhere(scope: PortalScope): Prisma.BranchWhereInput {
  return { gymId: scope.gymId, ...(scope.branchId === null ? {} : { id: scope.branchId }) };
}

/** Offers older than this that are over are left out of the portal list. */
const OFFER_HISTORY_DAYS = 60;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const planInclude = {
  offers: { orderBy: { startsAt: 'desc' } },
} satisfies Prisma.PlanInclude;

type PlanWithOffers = Prisma.PlanGetPayload<{ include: typeof planInclude }>;

function toOfferRow(row: PlanWithOffers['offers'][number]): OfferRow {
  return {
    id: row.id,
    planId: row.planId,
    title: row.title,
    price: row.price,
    wasPrice: row.wasPrice,
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: row.status,
    createdAt: row.createdAt,
  };
}

function toPlanRow(row: PlanWithOffers): PlanRow {
  const cutoff = Date.now() - OFFER_HISTORY_DAYS * MS_PER_DAY;
  return {
    id: row.id,
    branchId: row.branchId,
    months: row.months,
    price: row.price,
    renewalPrice: row.renewalPrice,
    joiningFee: row.joiningFee,
    freezeDays: row.freezeDays,
    refundDays: row.refundDays,
    verifiedAt: row.verifiedAt,
    offers: row.offers.filter((offer) => offer.endsAt.getTime() > cutoff).map(toOfferRow),
  };
}

@Injectable()
export class PrismaPortalPricingStore implements PortalPricingStore {
  constructor(private readonly prisma: PrismaService) {}

  async branches(scope: PortalScope): Promise<BranchRow[]> {
    const rows = await this.prisma.branch.findMany({
      where: branchWhere(scope),
      orderBy: { createdAt: 'asc' },
      include: { plans: { include: planInclude } },
    });
    return rows.map((row) => ({
      id: row.id,
      district: row.district,
      city: row.city,
      gender: row.gender,
      plans: row.plans.map(toPlanRow),
    }));
  }

  async plan(scope: PortalScope, planId: string): Promise<PlanRow | null> {
    const row = await this.prisma.plan.findFirst({
      where: { id: planId, branch: branchWhere(scope) },
      include: planInclude,
    });
    return row ? toPlanRow(row) : null;
  }

  async hasBranch(scope: PortalScope, branchId: string): Promise<boolean> {
    return (
      (await this.prisma.branch.count({ where: { id: branchId, ...branchWhere(scope) } })) === 1
    );
  }

  async updatePlan(planId: string, terms: PlanTerms, verifiedAt: Date): Promise<void> {
    await this.prisma.plan.update({ where: { id: planId }, data: { ...terms, verifiedAt } });
  }

  async createPlan(
    branchId: string,
    months: number,
    terms: PlanTerms,
    verifiedAt: Date,
  ): Promise<string | null> {
    try {
      const row = await this.prisma.plan.create({
        data: { branchId, months, ...terms, verifiedAt },
      });
      return row.id;
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  async createOffer(offer: NewOffer): Promise<string> {
    const row = await this.prisma.offer.create({
      data: { ...offer, status: 'PENDING_REVIEW', source: 'portal' },
    });
    return row.id;
  }

  async offer(scope: PortalScope, offerId: string): Promise<OfferRow | null> {
    const row = await this.prisma.offer.findFirst({
      where: { id: offerId, plan: { branch: branchWhere(scope) } },
    });
    return row ? toOfferRow(row) : null;
  }

  async deleteOffer(offerId: string): Promise<void> {
    // Bookings never point at an unapproved offer, so a pending one can simply go.
    await this.prisma.offer.delete({ where: { id: offerId } });
  }

  async endOffer(offerId: string, at: Date): Promise<void> {
    await this.prisma.offer.update({
      where: { id: offerId },
      data: { status: 'ENDED', endsAt: at },
    });
  }
}

const PAID_STATUSES = [BookingStatus.ISSUED, BookingStatus.CONFIRMED];

@Injectable()
export class PrismaPortalCouponStore implements PortalCouponStore {
  constructor(private readonly prisma: PrismaService) {}

  async list(gymId: string): Promise<CouponWithUsage[]> {
    const rows = await this.prisma.coupon.findMany({
      where: { gymId },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(rows.map((row) => this.withUsage(row)));
  }

  async find(gymId: string, couponId: string): Promise<CouponWithUsage | null> {
    const row = await this.prisma.coupon.findFirst({ where: { id: couponId, gymId } });
    return row ? this.withUsage(row) : null;
  }

  async create(coupon: NewCoupon): Promise<string | null> {
    try {
      return (await this.prisma.coupon.create({ data: coupon })).id;
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  async setActive(couponId: string, active: boolean): Promise<void> {
    await this.prisma.coupon.update({ where: { id: couponId }, data: { active } });
  }

  async delete(couponId: string): Promise<void> {
    await this.prisma.coupon.delete({ where: { id: couponId } });
  }

  private async withUsage(row: Parameters<typeof toCoupon>[0]): Promise<CouponWithUsage> {
    const [paid, any] = await Promise.all([
      this.prisma.booking.aggregate({
        where: { couponId: row.id, status: { in: PAID_STATUSES } },
        _sum: { discount: true },
      }),
      this.prisma.booking.count({ where: { couponId: row.id } }),
    ]);
    return {
      ...toCoupon(row),
      discountGiven: paid._sum.discount ?? 0,
      bookingCount: any,
      createdAt: row.createdAt,
    };
  }
}

function toInvoiceRow(row: Prisma.InvoiceGetPayload<object>): InvoiceRow {
  return {
    id: row.id,
    period: row.period,
    bookingCount: row.bookingCount,
    sales: row.sales.toFixed(2),
    commission: row.commission.toFixed(2),
    total: row.total.toFixed(2),
    status: row.status,
    dueAt: row.dueAt,
    paidAt: row.paidAt,
    paymentRef: row.paymentRef,
  };
}

@Injectable()
export class PrismaPortalPayoutReader implements PortalPayoutReader {
  constructor(private readonly prisma: PrismaService) {}

  async unbilledLines(gymId: string, from: Date, to: Date): Promise<StatementLine[]> {
    const rows = await this.prisma.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        invoiceId: null,
        confirmedAt: { gte: from, lt: to },
        plan: { branch: { gymId } },
      },
      select: { lockedPrice: true, discount: true, joiningFee: true, commission: true },
    });
    return rows.map((row) => ({
      paid: row.lockedPrice - row.discount + row.joiningFee,
      commission: row.commission?.toFixed(2) ?? '0.00',
    }));
  }

  async invoices(gymId: string): Promise<InvoiceRow[]> {
    const rows = await this.prisma.invoice.findMany({
      where: { gymId },
      orderBy: { period: 'desc' },
    });
    return rows.map(toInvoiceRow);
  }

  async invoice(gymId: string, invoiceId: string): Promise<InvoiceRow | null> {
    const row = await this.prisma.invoice.findFirst({ where: { id: invoiceId, gymId } });
    return row ? toInvoiceRow(row) : null;
  }

  async invoiceLines(invoiceId: string): Promise<InvoiceLine[]> {
    const rows = await this.prisma.booking.findMany({
      where: { invoiceId },
      orderBy: { confirmedAt: 'asc' },
      include: { plan: { select: { months: true, branch: { select: { district: true } } } } },
    });
    return rows.map((row) => ({
      bookingId: row.id,
      code: row.code,
      branchDistrict: row.plan.branch.district,
      planMonths: row.plan.months,
      confirmedAt: row.confirmedAt ?? row.updatedAt,
      paid: row.lockedPrice - row.discount + row.joiningFee,
      discount: row.discount,
      commission: row.commission?.toFixed(2) ?? '0.00',
    }));
  }
}

const staffInclude = {
  user: { select: { name: true, email: true } },
  branch: { select: { district: true } },
} satisfies Prisma.StaffInclude;

function toStaffRow(row: Prisma.StaffGetPayload<{ include: typeof staffInclude }>): StaffRow {
  return {
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    role: row.role,
    branchId: row.branchId,
    branchDistrict: row.branch?.district ?? null,
    createdAt: row.createdAt,
  };
}

const ROLE_ORDER: Readonly<Record<StaffRole, number>> = {
  OWNER: 0,
  BRANCH_MANAGER: 1,
  FRONT_DESK: 2,
};

@Injectable()
export class PrismaPortalStaffStore implements PortalStaffStore {
  constructor(private readonly prisma: PrismaService) {}

  async list(gymId: string): Promise<StaffRow[]> {
    const rows = await this.prisma.staff.findMany({
      where: { gymId },
      include: staffInclude,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toStaffRow).sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
  }

  async find(gymId: string, staffId: string): Promise<StaffRow | null> {
    const row = await this.prisma.staff.findFirst({
      where: { id: staffId, gymId },
      include: staffInclude,
    });
    return row ? toStaffRow(row) : null;
  }

  async userByEmail(email: string): Promise<ExistingUser | null> {
    const row = await this.prisma.user.findUnique({
      where: { email },
      include: { staff: { select: { gymId: true } } },
    });
    return row ? { id: row.id, role: row.role, gymIds: row.staff.map((s) => s.gymId) } : null;
  }

  async add(input: {
    readonly gymId: string;
    readonly email: string;
    readonly name: string;
    readonly existingUserId: string | null;
    readonly role: StaffRole;
    readonly branchId: string | null;
  }): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const userId =
        input.existingUserId ??
        (
          await tx.user.create({
            data: { email: input.email, name: input.name, role: Role.GYM_STAFF },
          })
        ).id;
      const staff = await tx.staff.create({
        data: { userId, gymId: input.gymId, role: input.role, branchId: input.branchId },
      });
      return staff.id;
    });
  }

  async update(staffId: string, role: StaffRole, branchId: string | null): Promise<void> {
    await this.prisma.staff.update({ where: { id: staffId }, data: { role, branchId } });
  }

  async remove(staffId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const staff = await tx.staff.findUniqueOrThrow({ where: { id: staffId } });
      // Check-ins they made stay on the books (time and commission); only the link goes.
      await tx.booking.updateMany({ where: { confirmedBy: staffId }, data: { confirmedBy: null } });
      await tx.staff.delete({ where: { id: staffId } });
      // Sign them out everywhere: the portal checks staff access on every request anyway.
      await tx.refreshToken.updateMany({
        where: { userId: staff.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  ownerCount(gymId: string): Promise<number> {
    return this.prisma.staff.count({ where: { gymId, role: 'OWNER' } });
  }
}
