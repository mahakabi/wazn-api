export type Gender = 'WOMEN' | 'MEN' | 'MIXED';
export type GymStatus = 'DRAFT' | 'LISTED' | 'PARTNER';
export type PlanMonths = 1 | 3 | 6 | 12;

export const PLAN_MONTHS: readonly PlanMonths[] = [1, 3, 6, 12];
export const GENDERS: readonly Gender[] = ['WOMEN', 'MEN', 'MIXED'];

export interface CatalogOffer {
  readonly id: string;
  readonly title: string;
  readonly price: number;
  readonly wasPrice: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/** Prices are whole SAR. `offers` holds only approved (LIVE) offers; timing is checked in the domain. */
export interface CatalogPlan {
  readonly id: string;
  readonly months: PlanMonths;
  readonly price: number;
  readonly renewalPrice: number;
  readonly joiningFee: number;
  readonly freezeDays: number;
  readonly refundDays: number;
  readonly verifiedAt: Date;
  /** Public page the price was read from; null when the gym gave it. */
  readonly sourceUrl: string | null;
  /** False when only the price is known (fees and terms unconfirmed). */
  readonly termsKnown: boolean;
  readonly offers: readonly CatalogOffer[];
}

export interface CatalogGym {
  readonly id: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly status: GymStatus;
  /** The gym's own colour (#RRGGBB), used for its avatar and its cover when it has no photo. */
  readonly brandColor?: string | null;
}

export interface CatalogBranch {
  readonly id: string;
  readonly gym: CatalogGym;
  readonly district: string;
  readonly city: string;
  readonly gender: Gender;
  readonly lat: number;
  readonly lng: number;
  readonly photos: readonly string[];
  /** Linked to Google Places: real photos are available. */
  readonly placeId: string | null;
  readonly plans: readonly CatalogPlan[];
  /** The gym's own cover: a branch with no photo of its own shows it, as the gym page does. */
  readonly gymCoverUrl?: string | null;
}
