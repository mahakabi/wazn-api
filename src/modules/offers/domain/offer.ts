export type StoredOfferStatus = 'PENDING_REVIEW' | 'SCHEDULED' | 'LIVE' | 'ENDED' | 'REJECTED';

/** What an offer looks like right now. LIVE offers outside their window read as SCHEDULED/ENDED. */
export type OfferDisplayStatus = StoredOfferStatus;

export const MAX_OFFER_DAYS = 90;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface OfferWindow {
  readonly startsAt: Date;
  readonly endsAt: Date;
}

export function offerDisplayStatus(
  status: StoredOfferStatus,
  window: OfferWindow,
  now: Date,
): OfferDisplayStatus {
  if (status !== 'LIVE' && status !== 'SCHEDULED') return status;
  if (now.getTime() >= window.endsAt.getTime()) return 'ENDED';
  if (now.getTime() < window.startsAt.getTime()) return 'SCHEDULED';
  return 'LIVE';
}

export type OfferProblem =
  'PRICE_NOT_LOWER' | 'ENDS_BEFORE_START' | 'ALREADY_ENDED' | 'TOO_LONG' | 'OVERLAPS_LIVE_OFFER';

/** Rules for a proposed offer on a plan priced [planPrice]. */
export function offerProblem(
  offer: OfferWindow & { readonly price: number },
  planPrice: number,
  now: Date,
): OfferProblem | null {
  if (offer.price <= 0 || offer.price >= planPrice) return 'PRICE_NOT_LOWER';
  if (offer.endsAt.getTime() <= offer.startsAt.getTime()) return 'ENDS_BEFORE_START';
  if (offer.endsAt.getTime() <= now.getTime()) return 'ALREADY_ENDED';
  if (offer.endsAt.getTime() - offer.startsAt.getTime() > MAX_OFFER_DAYS * MS_PER_DAY) {
    return 'TOO_LONG';
  }
  return null;
}

/** Two offer windows share at least one instant. */
export function windowsOverlap(a: OfferWindow, b: OfferWindow): boolean {
  return a.startsAt.getTime() < b.endsAt.getTime() && b.startsAt.getTime() < a.endsAt.getTime();
}

/** % off, rounded, for labels like "−25%". */
export function percentOff(price: number, wasPrice: number): number {
  return wasPrice <= 0 ? 0 : Math.round(((wasPrice - price) / wasPrice) * 100);
}
