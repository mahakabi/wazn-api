import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { Prisma, type Discovery as DiscoveryModel } from '../../../generated/prisma/client';
import { type KnownGym } from '../domain/gym-match';
import {
  type DiscoveryRow,
  type DiscoveryStatus,
  type DiscoveryStore,
  type NewListedGym,
  type PlanForOffer,
  type RunRow,
} from '../domain/ports/discovery-store';
import { type DiscoveryIssue, type KnownPlan, type NewDiscovery } from '../domain/review';
import { type LoggedEvent } from '../domain/scout-event';

const LIST_LIMIT = 200;

function toRow(row: DiscoveryModel & { planPrice: number | null }): DiscoveryRow {
  return {
    id: row.id,
    runId: row.runId,
    kind: row.kind,
    status: row.status,
    fingerprint: row.fingerprint,
    gymId: row.gymId,
    planId: row.planId,
    gymName: row.gymName,
    gymNameAr: row.gymNameAr,
    city: row.city,
    district: row.district,
    gender: row.gender,
    website: row.website,
    months: row.months,
    price: row.price,
    wasPrice: row.wasPrice,
    title: row.title,
    code: row.code,
    couponKind: row.couponKind,
    couponValue: row.couponValue,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    sourceUrl: row.sourceUrl,
    evidence: row.evidence,
    confidence: row.confidence === 'high' ? 'high' : 'low',
    issue: row.issue as DiscoveryIssue | null,
    createdAt: row.createdAt,
    reviewedAt: row.reviewedAt,
    resultId: row.resultId,
    planPrice: row.planPrice,
  };
}

function toRun(row: {
  id: string;
  trigger: string;
  startedAt: Date;
  finishedAt: Date | null;
  searches: number;
  found: number;
  added: number;
  error: string | null;
}): RunRow {
  return { ...row, trigger: row.trigger === 'SCHEDULE' ? 'SCHEDULE' : 'MANUAL' };
}

@Injectable()
export class PrismaDiscoveryStore implements DiscoveryStore {
  constructor(private readonly prisma: PrismaService) {}

  async knownGyms(city: string): Promise<KnownGym[]> {
    // All gyms, not only this city's: a chain new to the city is still the same brand.
    const rows = await this.prisma.gym.findMany({
      select: { id: true, nameEn: true, nameAr: true, branches: { select: { city: true } } },
    });
    return rows
      .map((row) => ({
        gymId: row.id,
        nameEn: row.nameEn,
        nameAr: row.nameAr,
        cities: [...new Set(row.branches.map((branch) => branch.city))],
      }))
      .sort((a, b) => Number(b.cities.includes(city)) - Number(a.cities.includes(city)));
  }

  async knownPlans(gymIds: readonly string[]): Promise<KnownPlan[]> {
    const rows = await this.prisma.plan.findMany({
      where: { branch: { gymId: { in: [...gymIds] } } },
      select: { id: true, months: true, price: true, branch: { select: { gymId: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      planId: row.id,
      gymId: row.branch.gymId,
      months: row.months,
      price: row.price,
    }));
  }

  async startRun(trigger: RunRow['trigger'], at: Date): Promise<string> {
    return (await this.prisma.discoveryRun.create({ data: { trigger, startedAt: at } })).id;
  }

  async runningSince(since: Date): Promise<RunRow | null> {
    const row = await this.prisma.discoveryRun.findFirst({
      where: { finishedAt: null, startedAt: { gte: since } },
      orderBy: { startedAt: 'desc' },
    });
    return row === null ? null : toRun(row);
  }

  async finishRun(
    runId: string,
    totals: { searches: number; found: number; added: number; error: string | null },
    at: Date,
  ): Promise<void> {
    await this.prisma.discoveryRun.update({
      where: { id: runId },
      data: { ...totals, finishedAt: at },
    });
  }

  async runs(limit: number): Promise<RunRow[]> {
    const rows = await this.prisma.discoveryRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
    });
    return rows.map(toRun);
  }

  async appendLog(runId: string, events: readonly LoggedEvent[]): Promise<void> {
    if (events.length === 0) return;
    // Append in SQL so concurrent writes never drop events.
    await this.prisma.$executeRaw`
      UPDATE discovery_runs SET log = log || ${JSON.stringify(events)}::jsonb WHERE id = ${runId}`;
  }

  async runLog(
    runId: string,
    after: number,
  ): Promise<{ finished: boolean; total: number; events: LoggedEvent[] } | null> {
    const row = await this.prisma.discoveryRun.findUnique({
      where: { id: runId },
      select: { finishedAt: true, log: true },
    });
    if (row === null) return null;
    const events = Array.isArray(row.log) ? (row.log as unknown as LoggedEvent[]) : [];
    return { finished: row.finishedAt !== null, total: events.length, events: events.slice(after) };
  }

  async addDiscoveries(runId: string, items: readonly NewDiscovery[]): Promise<number> {
    if (items.length === 0) return 0;
    const result = await this.prisma.discovery.createMany({
      data: items.map((item) => ({ ...item, runId })),
      skipDuplicates: true,
    });
    return result.count;
  }

  async list(status: DiscoveryStatus): Promise<DiscoveryRow[]> {
    const rows = await this.prisma.discovery.findMany({
      where: { status },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
    return this.withPlanPrices(rows);
  }

  async find(id: string): Promise<DiscoveryRow | null> {
    const row = await this.prisma.discovery.findUnique({ where: { id } });
    return row === null ? null : ((await this.withPlanPrices([row]))[0] ?? null);
  }

  async close(
    id: string,
    status: 'APPROVED' | 'REJECTED',
    reviewer: string,
    at: Date,
    resultId: string | null,
  ): Promise<boolean> {
    const result = await this.prisma.discovery.updateMany({
      where: { id, status: 'PENDING' },
      data: { status, reviewedBy: reviewer, reviewedAt: at, resultId },
    });
    return result.count === 1;
  }

  async planForOffer(planId: string): Promise<PlanForOffer | null> {
    const row = await this.prisma.plan.findUnique({
      where: { id: planId },
      select: {
        id: true,
        price: true,
        branch: { select: { gymId: true } },
        offers: {
          where: { status: { in: ['LIVE', 'SCHEDULED'] } },
          select: { startsAt: true, endsAt: true },
        },
      },
    });
    return row === null
      ? null
      : { planId: row.id, gymId: row.branch.gymId, price: row.price, liveOffers: row.offers };
  }

  async publishOffer(input: {
    planId: string;
    title: string;
    price: number;
    wasPrice: number;
    startsAt: Date;
    endsAt: Date;
    reviewer: string;
  }): Promise<string> {
    const { reviewer, ...offer } = input;
    const row = await this.prisma.offer.create({
      data: { ...offer, status: 'LIVE', source: 'ai:web', confidence: null, reviewedBy: reviewer },
    });
    return row.id;
  }

  async updatePrice(planId: string, price: number, sourceUrl: string, at: Date): Promise<void> {
    await this.prisma.plan.update({
      where: { id: planId },
      data: { price, sourceUrl, verifiedAt: at },
    });
  }

  async addPlan(
    gymId: string,
    plan: { months: number; price: number; sourceUrl: string },
    at: Date,
  ): Promise<string | null> {
    const branch = await this.prisma.branch.findFirst({
      where: { gymId },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (branch === null) return null;
    const row = await this.prisma.plan.create({
      data: {
        branchId: branch.id,
        months: plan.months,
        price: plan.price,
        renewalPrice: plan.price,
        sourceUrl: plan.sourceUrl,
        termsKnown: false,
        verifiedAt: at,
      },
    });
    return row.id;
  }

  async addPausedCoupon(input: {
    gymId: string;
    code: string;
    kind: 'PERCENT' | 'AMOUNT';
    value: number;
    startsAt: Date;
    endsAt: Date;
  }): Promise<string | null> {
    try {
      const row = await this.prisma.coupon.create({
        data: { ...input, maxRedemptions: null, active: false },
      });
      return row.id;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return null;
      }
      throw error;
    }
  }

  async createListedGym(gym: NewListedGym, at: Date): Promise<string> {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.gym.create({
        data: { nameEn: gym.nameEn, nameAr: gym.nameAr, website: gym.website, status: 'LISTED' },
      });
      const branch = await tx.branch.create({ data: { gymId: created.id, ...gym.branch } });
      if (gym.plan !== null) {
        await tx.plan.create({
          data: {
            branchId: branch.id,
            months: gym.plan.months,
            price: gym.plan.price,
            renewalPrice: gym.plan.price,
            sourceUrl: gym.plan.sourceUrl,
            termsKnown: false,
            verifiedAt: at,
          },
        });
      }
      return created.id;
    });
  }

  async gymBranches(gymId: string): Promise<{
    nameEn: string;
    branches: { id: string; district: string; city: string; placeId: string | null }[];
  } | null> {
    return this.prisma.gym.findUnique({
      where: { id: gymId },
      select: {
        nameEn: true,
        branches: { select: { id: true, district: true, city: true, placeId: true } },
      },
    });
  }

  async linkBranch(
    branchId: string,
    place: { placeId: string; lat: number; lng: number; address: string | null },
  ): Promise<void> {
    await this.prisma.branch.update({ where: { id: branchId }, data: place });
  }

  private async withPlanPrices(rows: DiscoveryModel[]): Promise<DiscoveryRow[]> {
    const planIds = rows.map((row) => row.planId).filter((id): id is string => id !== null);
    const plans = await this.prisma.plan.findMany({
      where: { id: { in: planIds } },
      select: { id: true, price: true },
    });
    const prices = new Map(plans.map((plan) => [plan.id, plan.price]));
    return rows.map((row) =>
      toRow({ ...row, planPrice: row.planId === null ? null : (prices.get(row.planId) ?? null) }),
    );
  }
}
