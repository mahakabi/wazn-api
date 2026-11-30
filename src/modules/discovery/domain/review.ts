import { createHash } from 'node:crypto';
import { isValidCouponCode, MAX_PERCENT, normalizeCouponCode } from '../../coupons/domain/coupon';
import { type Finding } from './finding';
import { type KnownGym, matchGym, nameTokens } from './gym-match';

export type DiscoveryKind = 'NEW_GYM' | 'OFFER' | 'PRICE' | 'COUPON';

export type DiscoveryIssue =
  | 'NO_PLAN'
  | 'PRICE_NOT_LOWER'
  | 'ALREADY_ENDED'
  | 'NO_END_DATE'
  | 'CODE_FORMAT'
  | 'PERCENT_RANGE'
  | 'SAME_PRICE'
  | 'NEW_PLAN';

export interface KnownPlan {
  readonly planId: string;
  readonly gymId: string;
  readonly months: number;
  readonly price: number;
}

/** A finding matched to Wazn's gyms and checked, ready to store for review. */
export interface NewDiscovery {
  readonly kind: DiscoveryKind;
  readonly fingerprint: string;
  readonly gymId: string | null;
  readonly planId: string | null;
  readonly gymName: string;
  readonly gymNameAr: string | null;
  readonly city: string;
  readonly district: string | null;
  readonly gender: Finding['gender'];
  readonly website: string | null;
  readonly months: number | null;
  readonly price: number | null;
  readonly wasPrice: number | null;
  readonly title: string | null;
  readonly code: string | null;
  readonly couponKind: Finding['couponKind'];
  readonly couponValue: number | null;
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly sourceUrl: string;
  readonly evidence: string;
  readonly confidence: Finding['confidence'];
  readonly issue: DiscoveryIssue | null;
}

/** Same gym + same deal = same fingerprint, whatever page it was read from. */
export function fingerprint(
  kind: DiscoveryKind,
  gymKey: string,
  parts: readonly (string | number | null)[],
): string {
  return createHash('sha256')
    .update([kind, gymKey, ...parts.map((part) => (part === null ? '' : String(part)))].join('|'))
    .digest('hex')
    .slice(0, 32);
}

/** Today (`YYYY-MM-DD`, Riyadh) is past the last day of the deal. */
function ended(endsOn: string | null, today: string): boolean {
  return endsOn !== null && endsOn < today;
}

/**
 * Decides what a finding means for Wazn: a new gym to list, a new offer or a price change on a
 * known plan, or a coupon. Returns null when there is nothing to review (e.g. an ended offer,
 * or a price that already matches).
 */
export function reviewFinding(
  finding: Finding,
  gyms: readonly KnownGym[],
  plans: readonly KnownPlan[],
  today: string,
): NewDiscovery | null {
  if (ended(finding.endsOn, today)) return null;

  const gym = matchGym(finding, gyms);
  const gymKey =
    gym?.gymId ?? `${nameTokens(finding.gymName).join('-')}@${finding.city.toLowerCase()}`;
  const plan =
    gym === null || finding.months === null
      ? undefined
      : plans.find((row) => row.gymId === gym.gymId && row.months === finding.months);
  const code =
    finding.code === null ? null : normalizeCouponCode(finding.code).replace(/[\s-]/g, '');

  const base = {
    gymId: gym?.gymId ?? null,
    planId: plan?.planId ?? null,
    gymName: finding.gymName,
    gymNameAr: finding.gymNameAr,
    city: finding.city,
    district: finding.district,
    gender: finding.gender,
    website: finding.website,
    months: finding.months,
    price: finding.price,
    wasPrice: finding.wasPrice,
    title: finding.title,
    code,
    couponKind: finding.couponKind,
    couponValue: finding.couponValue,
    startsOn: finding.startsOn,
    endsOn: finding.endsOn,
    sourceUrl: finding.sourceUrl,
    evidence: finding.evidence,
    confidence: finding.confidence,
  };

  if (gym === null) {
    // Unknown gym: list it first. Only a regular price becomes its plan; an offer or a code
    // is shown as evidence and comes back as its own item once the gym is on Wazn.
    const regular = finding.kind === 'PRICE';
    return {
      ...base,
      months: regular ? finding.months : null,
      price: regular ? finding.price : null,
      wasPrice: null,
      kind: 'NEW_GYM',
      fingerprint: fingerprint('NEW_GYM', gymKey, []),
      issue: null,
    };
  }

  if (finding.kind === 'COUPON') {
    let issue: DiscoveryIssue | null = null;
    if (code === null || !isValidCouponCode(code)) issue = 'CODE_FORMAT';
    else if (finding.couponKind === 'PERCENT' && (finding.couponValue ?? 0) > MAX_PERCENT) {
      issue = 'PERCENT_RANGE';
    } else if (finding.endsOn === null) issue = 'NO_END_DATE';
    return {
      ...base,
      kind: 'COUPON',
      fingerprint: fingerprint('COUPON', gymKey, [code]),
      issue,
    };
  }

  if (finding.kind === 'OFFER') {
    let issue: DiscoveryIssue | null = null;
    if (plan === undefined) issue = 'NO_PLAN';
    else if ((finding.price ?? 0) >= plan.price) issue = 'PRICE_NOT_LOWER';
    else if (finding.endsOn === null) issue = 'NO_END_DATE';
    return {
      ...base,
      kind: 'OFFER',
      fingerprint: fingerprint('OFFER', gymKey, [finding.months, finding.price, finding.endsOn]),
      issue,
    };
  }

  // Regular price. Same as Wazn's: nothing to do.
  if (plan?.price === finding.price) return null;
  return {
    ...base,
    kind: 'PRICE',
    fingerprint: fingerprint('PRICE', gymKey, [finding.months, finding.price]),
    // A length Wazn doesn't list yet: approving adds it as a new plan.
    issue: plan === undefined ? 'NEW_PLAN' : null,
  };
}
