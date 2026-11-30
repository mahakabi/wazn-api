import { type CouponKind } from '../../../coupons/domain/coupon';
import { type KnownGym } from '../gym-match';
import { type KnownPlan, type NewDiscovery } from '../review';
import { type LoggedEvent } from '../scout-event';

export type DiscoveryStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface DiscoveryRow extends NewDiscovery {
  readonly id: string;
  readonly runId: string;
  readonly status: DiscoveryStatus;
  readonly createdAt: Date;
  readonly reviewedAt: Date | null;
  readonly resultId: string | null;
  /** Wazn's current plan price, when matched. */
  readonly planPrice: number | null;
}

export interface RunRow {
  readonly id: string;
  readonly trigger: 'SCHEDULE' | 'MANUAL';
  readonly startedAt: Date;
  readonly finishedAt: Date | null;
  readonly searches: number;
  readonly found: number;
  readonly added: number;
  readonly error: string | null;
}

export interface PlanForOffer {
  readonly planId: string;
  readonly gymId: string;
  readonly price: number;
  /** Approved offers on the plan, for the one-live-offer rule. */
  readonly liveOffers: readonly { readonly startsAt: Date; readonly endsAt: Date }[];
}

export interface NewListedGym {
  readonly nameEn: string;
  readonly nameAr: string;
  readonly website: string | null;
  readonly branch: {
    readonly district: string;
    readonly city: string;
    readonly gender: 'WOMEN' | 'MEN' | 'MIXED';
    readonly lat: number;
    readonly lng: number;
    readonly placeId: string | null;
    readonly address: string | null;
  };
  /** Only the price is known: terms are marked unconfirmed. */
  readonly plan: {
    readonly months: number;
    readonly price: number;
    readonly sourceUrl: string;
  } | null;
}

export interface DiscoveryStore {
  knownGyms(city: string): Promise<KnownGym[]>;
  knownPlans(gymIds: readonly string[]): Promise<KnownPlan[]>;

  startRun(trigger: RunRow['trigger'], at: Date): Promise<string>;
  /** A run started after [since] and not finished: only one runs at a time. */
  runningSince(since: Date): Promise<RunRow | null>;
  finishRun(
    runId: string,
    totals: { searches: number; found: number; added: number; error: string | null },
    at: Date,
  ): Promise<void>;
  runs(limit: number): Promise<RunRow[]>;
  appendLog(runId: string, events: readonly LoggedEvent[]): Promise<void>;
  /** The run's events from index [after] on; null when there is no such run. */
  runLog(
    runId: string,
    after: number,
  ): Promise<{
    readonly finished: boolean;
    readonly total: number;
    readonly events: LoggedEvent[];
  } | null>;

  /** Saves new findings; ones already seen (same fingerprint) are skipped. Returns how many were added. */
  addDiscoveries(runId: string, items: readonly NewDiscovery[]): Promise<number>;
  list(status: DiscoveryStatus): Promise<DiscoveryRow[]>;
  find(id: string): Promise<DiscoveryRow | null>;
  /** Marks a pending item reviewed; false when it was already reviewed. */
  close(
    id: string,
    status: 'APPROVED' | 'REJECTED',
    reviewer: string,
    at: Date,
    resultId: string | null,
  ): Promise<boolean>;

  planForOffer(planId: string): Promise<PlanForOffer | null>;
  publishOffer(input: {
    planId: string;
    title: string;
    price: number;
    wasPrice: number;
    startsAt: Date;
    endsAt: Date;
    reviewer: string;
  }): Promise<string>;
  updatePrice(planId: string, price: number, sourceUrl: string, at: Date): Promise<void>;
  /** Adds a price-only plan (terms unconfirmed) to the gym's first branch; null if it has none. */
  addPlan(
    gymId: string,
    plan: { months: number; price: number; sourceUrl: string },
    at: Date,
  ): Promise<string | null>;
  addPausedCoupon(input: {
    gymId: string;
    code: string;
    kind: CouponKind;
    value: number;
    startsAt: Date;
    endsAt: Date;
  }): Promise<string | null>;
  createListedGym(gym: NewListedGym, at: Date): Promise<string>;

  /** Branches of a gym with what's needed to find them on Google Maps. Null: no such gym. */
  gymBranches(gymId: string): Promise<{
    readonly nameEn: string;
    readonly branches: readonly {
      readonly id: string;
      readonly district: string;
      readonly city: string;
      readonly placeId: string | null;
    }[];
  } | null>;
  linkBranch(
    branchId: string,
    place: { placeId: string; lat: number; lng: number; address: string | null },
  ): Promise<void>;
}

export const DISCOVERY_STORE = Symbol('DISCOVERY_STORE');
