import { isValidCouponCode, MAX_PERCENT, normalizeCouponCode } from '../../coupons/domain/coupon';
import { offerProblem, type OfferProblem } from '../../offers/domain/offer';
import { type Confidence, type Extraction, type FoundCoupon, type FoundOffer } from './extraction';

const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** A plan of the gym the source is about. */
export interface GymPlan {
  readonly planId: string;
  readonly months: number;
  readonly price: number;
  readonly branchDistrict: string;
}

export type OfferIssue = OfferProblem | 'NO_PLAN' | 'NO_END_DATE';

export interface OfferSuggestion {
  readonly title: string;
  readonly months: number | null;
  readonly branch: string | null;
  readonly price: number;
  /** As written in the post; Wazn always shows the plan's real price as "was". */
  readonly postedWasPrice: number | null;
  readonly startsAt: Date;
  readonly endsAt: Date | null;
  /** Best match; null when no plan or several equally good ones. */
  readonly planId: string | null;
  /** Plans the offer could be for (same length), for the reviewer to pick from. */
  readonly planIds: readonly string[];
  readonly issue: OfferIssue | null;
  readonly evidence: string;
  readonly confidence: Confidence;
}

export type CouponIssue = 'CODE_FORMAT' | 'PERCENT_RANGE' | 'NO_END_DATE' | 'ALREADY_ENDED';

export interface CouponSuggestion {
  readonly code: string;
  readonly kind: 'PERCENT' | 'AMOUNT';
  readonly value: number;
  readonly startsAt: Date;
  readonly endsAt: Date | null;
  readonly issue: CouponIssue | null;
  readonly evidence: string;
  readonly confidence: Confidence;
}

export interface Suggestions {
  readonly offers: readonly OfferSuggestion[];
  readonly coupons: readonly CouponSuggestion[];
  readonly notes: string | null;
}

/** Riyadh midnight starting [day] (`YYYY-MM-DD`). */
export function riyadhStartOf(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00Z`) - RIYADH_OFFSET_MS);
}

/** "Until 30 Nov" includes all of 30 Nov: the window closes at the next Riyadh midnight. */
export function riyadhEndOf(day: string): Date {
  return new Date(riyadhStartOf(day).getTime() + MS_PER_DAY);
}

function startOf(day: string | null, now: Date): Date {
  if (day === null) return now;
  const start = riyadhStartOf(day);
  return start.getTime() < now.getTime() ? now : start;
}

function sameText(a: string, b: string): boolean {
  const norm = (value: string): string => value.trim().toLowerCase();
  return norm(a).includes(norm(b)) || norm(b).includes(norm(a));
}

/** Plans of the right length; a branch named in the post narrows them down. */
export function matchPlans(
  offer: Pick<FoundOffer, 'months' | 'branch'>,
  plans: readonly GymPlan[],
): { planId: string | null; planIds: string[] } {
  if (offer.months === null) return { planId: null, planIds: [] };
  const sameLength = plans.filter((plan) => plan.months === offer.months);
  const branch = offer.branch;
  const inBranch =
    branch === null || branch === ''
      ? sameLength
      : sameLength.filter((plan) => sameText(plan.branchDistrict, branch));
  const best = inBranch.length > 0 ? inBranch : sameLength;
  return {
    planId: best.length === 1 ? (best[0]?.planId ?? null) : null,
    planIds: sameLength.map((plan) => plan.planId),
  };
}

function offerSuggestion(offer: FoundOffer, plans: readonly GymPlan[], now: Date): OfferSuggestion {
  const { planId, planIds } = matchPlans(offer, plans);
  const startsAt = startOf(offer.startsOn, now);
  const endsAt = offer.endsOn === null ? null : riyadhEndOf(offer.endsOn);
  const plan = plans.find((candidate) => candidate.planId === planId);

  let issue: OfferIssue | null = null;
  if (plan === undefined) issue = 'NO_PLAN';
  else if (endsAt === null) issue = 'NO_END_DATE';
  else issue = offerProblem({ price: offer.price, startsAt, endsAt }, plan.price, now);

  return {
    title: offer.title.slice(0, 60),
    months: offer.months,
    branch: offer.branch,
    price: offer.price,
    postedWasPrice: offer.wasPrice,
    startsAt,
    endsAt,
    planId,
    planIds,
    issue,
    evidence: offer.evidence,
    confidence: offer.confidence,
  };
}

function couponSuggestion(coupon: FoundCoupon, now: Date): CouponSuggestion {
  const code = normalizeCouponCode(coupon.code).replace(/[\s-]/g, '');
  const startsAt = startOf(coupon.startsOn, now);
  const endsAt = coupon.endsOn === null ? null : riyadhEndOf(coupon.endsOn);

  let issue: CouponIssue | null = null;
  if (!isValidCouponCode(code)) issue = 'CODE_FORMAT';
  else if (coupon.kind === 'PERCENT' && coupon.value > MAX_PERCENT) issue = 'PERCENT_RANGE';
  else if (endsAt === null) issue = 'NO_END_DATE';
  else if (endsAt.getTime() <= now.getTime()) issue = 'ALREADY_ENDED';

  return {
    code,
    kind: coupon.kind,
    value: coupon.value,
    startsAt,
    endsAt,
    issue,
    evidence: coupon.evidence,
    confidence: coupon.confidence,
  };
}

/**
 * Turns what the model found into suggestions a reviewer can act on: matched to the gym's
 * plans, dated in Riyadh time, and checked against the same rules the portal uses. Nothing
 * here saves anything — a person decides.
 */
export function buildSuggestions(
  extraction: Extraction,
  plans: readonly GymPlan[],
  now: Date,
): Suggestions {
  return {
    offers: extraction.offers.map((offer) => offerSuggestion(offer, plans, now)),
    coupons: extraction.coupons.map((coupon) => couponSuggestion(coupon, now)),
    notes: extraction.notes,
  };
}
