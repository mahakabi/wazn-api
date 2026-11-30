import { Inject, Injectable } from '@nestjs/common';
import { BranchNotFoundError } from '../../catalog/domain/errors/branch-not-found.error';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { PlanNotFoundError } from '../../bookings/domain/errors/plan-not-found.error';
import { daysSince } from '../../catalog/domain/plan-pricing';
import {
  offerDisplayStatus,
  offerProblem,
  percentOff,
  windowsOverlap,
} from '../../offers/domain/offer';
import { SETTINGS_READER, type SettingsReader } from '../../settings/domain/settings-reader';
import {
  type PortalBranchPricing,
  type PortalOffer,
  type PortalPlan,
} from '../domain/business-views';
import {
  OfferInvalidError,
  OfferNotFoundError,
  PlanExistsError,
} from '../domain/errors/business.errors';
import {
  type OfferRow,
  type PlanRow,
  type PlanTerms,
  PORTAL_PRICING_STORE,
  type PortalPricingStore,
} from '../domain/ports/portal-business-store';
import { PortalAccess, scopeOf } from './portal-access';

export function toPortalOffer(row: OfferRow, now: Date): PortalOffer {
  return {
    id: row.id,
    planId: row.planId,
    title: row.title,
    price: row.price,
    wasPrice: row.wasPrice,
    percentOff: percentOff(row.price, row.wasPrice),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: offerDisplayStatus(row.status, row, now),
    createdAt: row.createdAt,
  };
}

function toPortalPlan(row: PlanRow, now: Date, freshnessDays: number): PortalPlan {
  return {
    id: row.id,
    months: row.months,
    price: row.price,
    renewalPrice: row.renewalPrice,
    joiningFee: row.joiningFee,
    freezeDays: row.freezeDays,
    refundDays: row.refundDays,
    verifiedAt: row.verifiedAt,
    stale: daysSince(row.verifiedAt, now) > freshnessDays,
    offers: row.offers.map((offer) => toPortalOffer(offer, now)),
  };
}

/** Prices & offers page: every branch in the caller's scope with its plans and offers. */
@Injectable()
export class ListPricingUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PRICING_STORE) private readonly store: PortalPricingStore,
    @Inject(SETTINGS_READER) private readonly settings: SettingsReader,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string): Promise<PortalBranchPricing[]> {
    const access = await this.access.require(userId, 'MANAGE_PRICING');
    const now = this.clock.now();
    const { priceFreshnessDays } = await this.settings.get();
    const branches = await this.store.branches(scopeOf(access));
    return branches.map((branch) => ({
      branchId: branch.id,
      district: branch.district,
      city: branch.city,
      gender: branch.gender,
      plans: [...branch.plans]
        .sort((a, b) => a.months - b.months)
        .map((plan) => toPortalPlan(plan, now, priceFreshnessDays)),
    }));
  }
}

/** Saving prices (even unchanged) confirms them: verifiedAt = now, so the stale warning clears. */
@Injectable()
export class UpdatePlanUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PRICING_STORE) private readonly store: PortalPricingStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, planId: string, terms: PlanTerms): Promise<void> {
    const access = await this.access.require(userId, 'MANAGE_PRICING');
    const plan = await this.store.plan(scopeOf(access), planId);
    if (plan === null) throw new PlanNotFoundError(planId);
    await this.store.updatePlan(planId, terms, this.clock.now());
  }
}

@Injectable()
export class CreatePlanUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PRICING_STORE) private readonly store: PortalPricingStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(
    userId: string,
    branchId: string,
    months: number,
    terms: PlanTerms,
  ): Promise<string> {
    const access = await this.access.require(userId, 'MANAGE_PRICING');
    if (!(await this.store.hasBranch(scopeOf(access), branchId)))
      throw new BranchNotFoundError(branchId);
    const id = await this.store.createPlan(branchId, months, terms, this.clock.now());
    if (id === null) throw new PlanExistsError();
    return id;
  }
}

export interface OfferInput {
  readonly planId: string;
  readonly title: string;
  readonly price: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/**
 * Gyms propose offers; nothing goes live until Wazn approves it (PENDING_REVIEW). The
 * "was" price is the plan's current price, so the discount shown to members is honest.
 */
@Injectable()
export class SubmitOfferUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PRICING_STORE) private readonly store: PortalPricingStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, input: OfferInput): Promise<PortalOffer> {
    const access = await this.access.require(userId, 'MANAGE_PRICING');
    const now = this.clock.now();
    const plan = await this.store.plan(scopeOf(access), input.planId);
    if (plan === null) throw new PlanNotFoundError(input.planId);

    const problem = offerProblem(input, plan.price, now);
    if (problem !== null) throw new OfferInvalidError(problem);
    const clash = plan.offers.some(
      (offer) =>
        (offer.status === 'LIVE' || offer.status === 'SCHEDULED') &&
        offer.endsAt.getTime() > now.getTime() &&
        windowsOverlap(offer, input),
    );
    if (clash) throw new OfferInvalidError('OVERLAPS_LIVE_OFFER');

    const offer = {
      planId: plan.id,
      title: input.title.trim(),
      price: input.price,
      wasPrice: plan.price,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    };
    const id = await this.store.createOffer(offer);
    return toPortalOffer({ ...offer, id, status: 'PENDING_REVIEW', createdAt: now }, now);
  }
}

/** Pending: withdrawn (deleted). Approved: ended now. Already over: nothing to do. */
@Injectable()
export class WithdrawOfferUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PRICING_STORE) private readonly store: PortalPricingStore,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, offerId: string): Promise<void> {
    const access = await this.access.require(userId, 'MANAGE_PRICING');
    const offer = await this.store.offer(scopeOf(access), offerId);
    if (offer === null) throw new OfferNotFoundError();
    const now = this.clock.now();
    switch (offerDisplayStatus(offer.status, offer, now)) {
      case 'PENDING_REVIEW':
      case 'REJECTED':
        await this.store.deleteOffer(offerId);
        return;
      case 'LIVE':
      case 'SCHEDULED':
        await this.store.endOffer(offerId, now);
        return;
      default:
        return;
    }
  }
}
