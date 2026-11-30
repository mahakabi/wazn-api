import { type KnownGym } from '../domain/gym-match';
import {
  type DiscoveryRow,
  type DiscoveryStatus,
  type DiscoveryStore,
  type NewListedGym,
  type PlanForOffer,
  type RunRow,
} from '../domain/ports/discovery-store';
import { type KnownPlan, type NewDiscovery } from '../domain/review';
import { type LoggedEvent } from '../domain/scout-event';

interface BranchRow {
  id: string;
  district: string;
  city: string;
  placeId: string | null;
}

/** In-memory store for service tests. */
export class MemoryDiscoveryStore implements DiscoveryStore {
  gyms: KnownGym[] = [];
  plans: KnownPlan[] = [];
  runsList: RunRow[] = [];
  items: DiscoveryRow[] = [];
  offers: { planId: string; price: number; wasPrice: number; startsAt: Date; endsAt: Date }[] = [];
  coupons: { gymId: string; code: string }[] = [];
  createdGyms: NewListedGym[] = [];
  prices: { planId: string; price: number }[] = [];

  knownGyms(): Promise<KnownGym[]> {
    return Promise.resolve(this.gyms);
  }
  knownPlans(gymIds: readonly string[]): Promise<KnownPlan[]> {
    return Promise.resolve(this.plans.filter((plan) => gymIds.includes(plan.gymId)));
  }
  startRun(trigger: RunRow['trigger'], at: Date): Promise<string> {
    const id = `run${this.runsList.length + 1}`;
    this.runsList.push({
      id,
      trigger,
      startedAt: at,
      finishedAt: null,
      searches: 0,
      found: 0,
      added: 0,
      error: null,
    });
    return Promise.resolve(id);
  }
  runningSince(since: Date): Promise<RunRow | null> {
    return Promise.resolve(
      this.runsList.find((run) => run.finishedAt === null && run.startedAt >= since) ?? null,
    );
  }
  finishRun(
    runId: string,
    totals: { searches: number; found: number; added: number; error: string | null },
    at: Date,
  ): Promise<void> {
    this.runsList = this.runsList.map((run) =>
      run.id === runId ? { ...run, ...totals, finishedAt: at } : run,
    );
    return Promise.resolve();
  }
  logs = new Map<string, LoggedEvent[]>();
  appendLog(runId: string, events: readonly LoggedEvent[]): Promise<void> {
    this.logs.set(runId, [...(this.logs.get(runId) ?? []), ...events]);
    return Promise.resolve();
  }
  runLog(
    runId: string,
    after: number,
  ): Promise<{ finished: boolean; total: number; events: LoggedEvent[] } | null> {
    const run = this.runsList.find((row) => row.id === runId);
    if (run === undefined) return Promise.resolve(null);
    const events = this.logs.get(runId) ?? [];
    return Promise.resolve({
      finished: run.finishedAt !== null,
      total: events.length,
      events: events.slice(after),
    });
  }
  runs(): Promise<RunRow[]> {
    return Promise.resolve(this.runsList);
  }
  addDiscoveries(runId: string, items: readonly NewDiscovery[]): Promise<number> {
    let added = 0;
    for (const item of items) {
      if (this.items.some((row) => row.fingerprint === item.fingerprint)) continue;
      this.items.push({
        ...item,
        id: `d${this.items.length + 1}`,
        runId,
        status: 'PENDING',
        createdAt: new Date(),
        reviewedAt: null,
        resultId: null,
        planPrice: this.plans.find((plan) => plan.planId === item.planId)?.price ?? null,
      });
      added += 1;
    }
    return Promise.resolve(added);
  }
  list(status: DiscoveryStatus): Promise<DiscoveryRow[]> {
    return Promise.resolve(this.items.filter((item) => item.status === status));
  }
  find(id: string): Promise<DiscoveryRow | null> {
    return Promise.resolve(this.items.find((item) => item.id === id) ?? null);
  }
  close(
    id: string,
    status: 'APPROVED' | 'REJECTED',
    _r: string,
    at: Date,
    resultId: string | null,
  ): Promise<boolean> {
    const item = this.items.find((row) => row.id === id);
    if (item?.status !== 'PENDING') return Promise.resolve(false);
    this.items = this.items.map((row) =>
      row.id === id ? { ...row, status, reviewedAt: at, resultId } : row,
    );
    return Promise.resolve(true);
  }
  planForOffer(planId: string): Promise<PlanForOffer | null> {
    const plan = this.plans.find((row) => row.planId === planId);
    return Promise.resolve(
      plan === undefined
        ? null
        : {
            planId,
            gymId: plan.gymId,
            price: plan.price,
            liveOffers: this.offers.filter((o) => o.planId === planId),
          },
    );
  }
  publishOffer(input: {
    planId: string;
    price: number;
    wasPrice: number;
    startsAt: Date;
    endsAt: Date;
  }): Promise<string> {
    this.offers.push(input);
    return Promise.resolve(`offer${this.offers.length}`);
  }
  updatePrice(planId: string, price: number): Promise<void> {
    this.prices.push({ planId, price });
    return Promise.resolve();
  }
  addedPlans: { gymId: string; months: number; price: number }[] = [];
  addPlan(gymId: string, plan: { months: number; price: number }): Promise<string | null> {
    this.addedPlans.push({ gymId, ...plan });
    return Promise.resolve(`plan${this.addedPlans.length}`);
  }
  addPausedCoupon(input: { gymId: string; code: string }): Promise<string | null> {
    if (this.coupons.some((c) => c.gymId === input.gymId && c.code === input.code))
      return Promise.resolve(null);
    this.coupons.push(input);
    return Promise.resolve(`coupon${this.coupons.length}`);
  }
  branches: BranchRow[] = [];
  linked: { branchId: string; placeId: string }[] = [];

  gymBranches(gymId: string): Promise<{ nameEn: string; branches: BranchRow[] } | null> {
    return Promise.resolve(
      gymId === 'ft' ? { nameEn: 'Fitness Time', branches: this.branches } : null,
    );
  }
  linkBranch(branchId: string, place: { placeId: string }): Promise<void> {
    this.linked.push({ branchId, placeId: place.placeId });
    return Promise.resolve();
  }
  createListedGym(gym: NewListedGym): Promise<string> {
    this.createdGyms.push(gym);
    return Promise.resolve(`gym${this.createdGyms.length}`);
  }
}
