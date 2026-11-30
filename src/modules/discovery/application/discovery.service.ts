import { Inject, Injectable, Logger } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { PLACE_FINDER, type PlaceFinder } from '../../../common/domain/place-finder';
import { riyadhDayKey } from '../../../common/domain/riyadh-day';
import { AppConfigService } from '../../../config/app-config.service';
import {
  CouponCodeTakenError,
  CouponTermsInvalidError,
  OfferInvalidError,
} from '../../gym-portal/domain/errors/business.errors';
import { isValidCouponCode, MAX_PERCENT } from '../../coupons/domain/coupon';
import { offerProblem, windowsOverlap } from '../../offers/domain/offer';
import { GymNotFoundError } from '../../gyms/domain/errors/gym-not-found.error';
import { AiNotConfiguredError } from '../../intake/domain/intake.errors';
import {
  DiscoveryClosedError,
  DiscoveryIncompleteError,
  DiscoveryNotFoundError,
  DiscoveryRunningError,
  PlacesNotConfiguredError,
} from '../domain/discovery.errors';
import {
  DISCOVERY_STORE,
  type DiscoveryRow,
  type DiscoveryStatus,
  type DiscoveryStore,
  type RunRow,
} from '../domain/ports/discovery-store';
import { WEB_SCOUT, type WebScout } from '../domain/ports/web-scout';
import { type NewDiscovery, reviewFinding } from '../domain/review';
import { type LoggedEvent, type ScoutEvent, trimEvent } from '../domain/scout-event';

const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** A run that never finished (crash) stops blocking new runs after this. */
const STALE_RUN_MS = 60 * 60 * 1000;

const riyadhStart = (day: string): Date =>
  new Date(Date.parse(`${day}T00:00:00Z`) - RIYADH_OFFSET_MS);
const riyadhEnd = (day: string): Date => new Date(riyadhStart(day).getTime() + MS_PER_DAY);

/** City centres, used only when a new gym's branch can't be found on Google Maps. */
const CITY_CENTRES: Readonly<Record<string, { lat: number; lng: number }>> = {
  riyadh: { lat: 24.7136, lng: 46.6753 },
  jeddah: { lat: 21.5433, lng: 39.1728 },
  dammam: { lat: 26.4207, lng: 50.0888 },
  khobar: { lat: 26.2172, lng: 50.1971 },
  'al khobar': { lat: 26.2172, lng: 50.1971 },
  mecca: { lat: 21.3891, lng: 39.8579 },
  makkah: { lat: 21.3891, lng: 39.8579 },
  medina: { lat: 24.5247, lng: 39.5692 },
  madinah: { lat: 24.5247, lng: 39.5692 },
};

export interface ApproveInput {
  readonly planId?: string;
  readonly price?: number;
  readonly title?: string;
  readonly endsOn?: string;
  readonly nameAr?: string;
  readonly gender?: 'WOMEN' | 'MEN' | 'MIXED';
}

/**
 * The AI discovery engine. It searches the web city by city, turns what it reads into review
 * items, and never publishes anything itself: each item goes live only when an admin approves.
 */
@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);

  constructor(
    @Inject(DISCOVERY_STORE) private readonly store: DiscoveryStore,
    @Inject(WEB_SCOUT) private readonly scout: WebScout,
    @Inject(PLACE_FINDER) private readonly places: PlaceFinder,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly config: AppConfigService,
  ) {}

  get enabled(): boolean {
    return this.scout.enabled;
  }

  /** False until GOOGLE_MAPS_KEY is set: the admin hides "Link to Google Maps". */
  get placesEnabled(): boolean {
    return this.places.enabled;
  }

  /** Starts a run and returns its id; the search itself continues in the background. */
  async start(trigger: RunRow['trigger']): Promise<{ runId: string }> {
    if (!this.scout.enabled) throw new AiNotConfiguredError();
    const now = this.clock.now();
    if ((await this.store.runningSince(new Date(now.getTime() - STALE_RUN_MS))) !== null) {
      throw new DiscoveryRunningError();
    }
    const runId = await this.store.startRun(trigger, now);
    void this.run(runId).catch((error: unknown) => {
      this.logger.error(`Discovery run ${runId} failed: ${String(error)}`);
    });
    return { runId };
  }

  /** One full run over the configured cities. Exposed for tests (awaitable). */
  async run(runId: string): Promise<void> {
    const cities = this.config.get('DISCOVERY_CITIES');
    const maxSearches = this.config.get('DISCOVERY_MAX_SEARCHES');
    const log = this.liveLog(runId);
    let searches = 0;
    let found = 0;
    let added = 0;
    const errors: string[] = [];

    for (const city of cities) {
      log.emit({ type: 'city', city });
      try {
        const today = riyadhDayKey(this.clock.now());
        const gyms = await this.store.knownGyms(city);
        const result = await this.scout.scout(
          { city, today, knownGyms: gyms.map((gym) => gym.nameEn), maxSearches },
          (event) => {
            log.emit(event);
          },
        );
        searches += result.searches;
        found += result.findings.length;
        const plans = await this.store.knownPlans(gyms.map((gym) => gym.gymId));
        // Regular prices first, so a new gym is listed with its price rather than an offer.
        const ordered = [...result.findings].sort(
          (a, b) => Number(b.kind === 'PRICE') - Number(a.kind === 'PRICE'),
        );
        const items = dedupe(
          ordered
            .map((finding) => reviewFinding(finding, gyms, plans, today))
            .filter((item): item is NewDiscovery => item !== null),
        );
        for (const item of items) {
          log.emit({
            type: 'found',
            kind: item.kind,
            gymName: item.gymName,
            detail: describe(item),
          });
        }
        const fresh = await this.store.addDiscoveries(runId, items);
        if (items.length > fresh) log.emit({ type: 'skipped', count: items.length - fresh });
        added += fresh;
      } catch (error) {
        const text = `${city}: ${error instanceof Error ? error.message : String(error)}`;
        errors.push(text);
        log.emit({ type: 'error', text });
      }
    }
    log.emit({ type: 'done', searches, found, added });
    await log.flush();
    await this.store.finishRun(
      runId,
      { searches, found, added, error: errors.length > 0 ? errors.join('; ').slice(0, 500) : null },
      this.clock.now(),
    );
  }

  /** Live progress of a run, for the admin page to poll. */
  async runLog(
    runId: string,
    after: number,
  ): Promise<{ finished: boolean; total: number; events: LoggedEvent[] }> {
    const log = await this.store.runLog(runId, Math.max(0, after));
    if (log === null) throw new DiscoveryNotFoundError();
    return log;
  }

  /** Buffers events and writes them in order, a few times a second. */
  private liveLog(runId: string): {
    emit: (event: ScoutEvent) => void;
    flush: () => Promise<void>;
  } {
    let pending: LoggedEvent[] = [];
    let chain: Promise<void> = Promise.resolve();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const write = (): Promise<void> => {
      timer = null;
      const batch = pending;
      pending = [];
      chain = chain
        .then(() => this.store.appendLog(runId, batch))
        .catch((error: unknown) => {
          this.logger.warn(`Discovery log write failed: ${String(error)}`);
        });
      return chain;
    };
    return {
      emit: (event) => {
        pending.push({ ...trimEvent(event), at: this.clock.now().toISOString() });
        timer ??= setTimeout(() => {
          void write();
        }, 300);
      },
      flush: () => {
        if (timer !== null) clearTimeout(timer);
        return write();
      },
    };
  }

  runs(): Promise<RunRow[]> {
    return this.store.runs(10);
  }

  list(status: DiscoveryStatus): Promise<DiscoveryRow[]> {
    return this.store.list(status);
  }

  async reject(id: string, reviewer: string): Promise<void> {
    await this.pending(id);
    if (!(await this.store.close(id, 'REJECTED', reviewer, this.clock.now(), null))) {
      throw new DiscoveryClosedError();
    }
  }

  /** Puts the item live (offer, price, coupon, or a new listed gym). The admin's edits win. */
  async approve(id: string, reviewer: string, input: ApproveInput): Promise<{ resultId: string }> {
    const item = await this.pending(id);
    const now = this.clock.now();
    let resultId: string;
    switch (item.kind) {
      case 'OFFER':
        resultId = await this.approveOffer(item, input, reviewer, now);
        break;
      case 'PRICE':
        resultId = await this.approvePrice(item, input, now);
        break;
      case 'COUPON':
        resultId = await this.approveCoupon(item, input, now);
        break;
      case 'NEW_GYM':
        resultId = await this.approveGym(item, input, now);
        break;
    }
    if (!(await this.store.close(id, 'APPROVED', reviewer, now, resultId))) {
      throw new DiscoveryClosedError();
    }
    return { resultId };
  }

  /**
   * Finds each branch of a gym on Google Maps and stores its place: exact pin, address and
   * real photos. Branches already linked are left alone.
   */
  async linkPlaces(gymId: string): Promise<{ linked: number; total: number }> {
    if (!this.places.enabled) throw new PlacesNotConfiguredError();
    const gym = await this.store.gymBranches(gymId);
    if (gym === null) throw new GymNotFoundError(gymId);
    let linked = 0;
    for (const branch of gym.branches) {
      if (branch.placeId !== null) {
        linked += 1;
        continue;
      }
      const place = await this.places.find(`${gym.nameEn} ${branch.district} ${branch.city}`);
      if (place === null) continue;
      await this.store.linkBranch(branch.id, {
        placeId: place.placeId,
        lat: place.lat,
        lng: place.lng,
        address: place.address,
      });
      linked += 1;
    }
    return { linked, total: gym.branches.length };
  }

  private async pending(id: string): Promise<DiscoveryRow> {
    const item = await this.store.find(id);
    if (item === null) throw new DiscoveryNotFoundError();
    if (item.status !== 'PENDING') throw new DiscoveryClosedError();
    return item;
  }

  private async approveOffer(
    item: DiscoveryRow,
    input: ApproveInput,
    reviewer: string,
    now: Date,
  ): Promise<string> {
    const planId = input.planId ?? item.planId;
    if (planId === null) throw new DiscoveryIncompleteError('NO_PLAN');
    const endsOn = input.endsOn ?? item.endsOn;
    if (endsOn === null) throw new DiscoveryIncompleteError('NO_END_DATE');
    const plan = await this.store.planForOffer(planId);
    if (plan === null || (item.gymId !== null && plan.gymId !== item.gymId)) {
      throw new DiscoveryIncompleteError('NO_PLAN');
    }
    const price = input.price ?? item.price ?? 0;
    const startsAt =
      item.startsOn === null || riyadhStart(item.startsOn) < now ? now : riyadhStart(item.startsOn);
    const window = { startsAt, endsAt: riyadhEnd(endsOn) };
    const problem = offerProblem({ ...window, price }, plan.price, now);
    if (problem !== null) throw new OfferInvalidError(problem);
    if (plan.liveOffers.some((offer) => windowsOverlap(offer, window))) {
      throw new OfferInvalidError('OVERLAPS_LIVE_OFFER');
    }
    return this.store.publishOffer({
      planId,
      title: (input.title ?? item.title ?? 'Limited-time offer').slice(0, 60),
      price,
      wasPrice: plan.price,
      ...window,
      reviewer,
    });
  }

  private async approvePrice(item: DiscoveryRow, input: ApproveInput, now: Date): Promise<string> {
    const planId = input.planId ?? item.planId;
    const price = input.price ?? item.price;
    if (price === null || price <= 0) throw new DiscoveryIncompleteError('NO_PRICE');
    if (planId === null) {
      // The gym has no plan of this length yet: add it.
      if (item.gymId === null || item.months === null)
        throw new DiscoveryIncompleteError('NO_PLAN');
      const added = await this.store.addPlan(
        item.gymId,
        { months: item.months, price, sourceUrl: item.sourceUrl },
        now,
      );
      if (added === null) throw new DiscoveryIncompleteError('NO_BRANCH');
      return added;
    }
    await this.store.updatePrice(planId, price, item.sourceUrl, now);
    return planId;
  }

  private async approveCoupon(item: DiscoveryRow, input: ApproveInput, now: Date): Promise<string> {
    if (item.gymId === null || item.code === null || item.couponKind === null) {
      throw new DiscoveryIncompleteError('NOT_A_COUPON');
    }
    const value = item.couponValue ?? 0;
    if (!isValidCouponCode(item.code)) throw new CouponTermsInvalidError('CODE_FORMAT');
    if (item.couponKind === 'PERCENT' && (value < 1 || value > MAX_PERCENT)) {
      throw new CouponTermsInvalidError('PERCENT_RANGE');
    }
    const endsOn = input.endsOn ?? item.endsOn;
    if (endsOn === null) throw new DiscoveryIncompleteError('NO_END_DATE');
    const couponId = await this.store.addPausedCoupon({
      gymId: item.gymId,
      code: item.code,
      kind: item.couponKind,
      value,
      startsAt: now,
      endsAt: riyadhEnd(endsOn),
    });
    if (couponId === null) throw new CouponCodeTakenError();
    return couponId;
  }

  private async approveGym(item: DiscoveryRow, input: ApproveInput, now: Date): Promise<string> {
    const place = this.places.enabled
      ? await this.places.find([item.gymName, item.district, item.city].filter(Boolean).join(' '))
      : null;
    const centre = CITY_CENTRES[item.city.toLowerCase()];
    if (place === null && centre === undefined) throw new DiscoveryIncompleteError('NO_LOCATION');
    const price = input.price ?? item.price;
    return this.store.createListedGym(
      {
        nameEn: item.gymName,
        nameAr: input.nameAr ?? item.gymNameAr ?? item.gymName,
        website: item.website ?? place?.website ?? null,
        branch: {
          district: place?.district ?? item.district ?? item.city,
          city: item.city,
          gender: input.gender ?? item.gender ?? 'MIXED',
          lat: place?.lat ?? (centre as { lat: number }).lat,
          lng: place?.lng ?? (centre as { lng: number }).lng,
          placeId: place?.placeId ?? null,
          address: place?.address ?? null,
        },
        plan:
          item.months !== null && price !== null && item.kind === 'NEW_GYM'
            ? { months: item.months, price, sourceUrl: item.sourceUrl }
            : null,
      },
      now,
    );
  }
}

/** One line for the live feed: "12 months · 1,799 SAR", "Code FIT25 · 25%". */
function describe(item: NewDiscovery): string {
  if (item.kind === 'COUPON') {
    const value =
      item.couponKind === 'PERCENT'
        ? `${item.couponValue ?? ''}%`
        : `${item.couponValue ?? ''} SAR`;
    return `Code ${item.code ?? ''} · ${value}`;
  }
  const parts: string[] = [];
  if (item.months !== null) parts.push(`${item.months} mo`);
  if (item.price !== null) parts.push(`${item.price.toLocaleString('en-US')} SAR`);
  if (item.kind === 'NEW_GYM') parts.push([item.district, item.city].filter(Boolean).join(', '));
  return parts.filter((part) => part !== '').join(' · ');
}

/** Two pages saying the same thing in one run: keep the first. */
function dedupe(items: readonly NewDiscovery[]): NewDiscovery[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.fingerprint)) return false;
    seen.add(item.fingerprint);
    return true;
  });
}
