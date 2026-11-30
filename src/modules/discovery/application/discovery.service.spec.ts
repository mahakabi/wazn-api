import { FixedClock } from '../../../common/testing/fixed-clock';
import { FakePlaceFinder } from '../../../common/testing/fake-place.finder';
import { type AppConfigService } from '../../../config/app-config.service';
import { type Finding } from '../domain/finding';
import { MemoryDiscoveryStore } from '../testing/memory-discovery.store';
import { ScriptedWebScout } from '../testing/scripted-web.scout';
import { DiscoveryService } from './discovery.service';

const settings: Record<string, unknown> = {
  DISCOVERY_CITIES: ['Riyadh', 'Jeddah'],
  DISCOVERY_MAX_SEARCHES: 4,
};
const config = { get: (key: string) => settings[key] } as unknown as AppConfigService;

const finding = (changes: Partial<Finding> = {}): Finding => ({
  kind: 'OFFER',
  gymName: 'Fitness Time',
  gymNameAr: null,
  city: 'Riyadh',
  district: null,
  gender: null,
  website: null,
  months: 12,
  price: 4999,
  wasPrice: null,
  title: 'Winter offer',
  code: null,
  couponKind: null,
  couponValue: null,
  startsOn: null,
  endsOn: '2026-12-15',
  sourceUrl: 'https://fitnesstime.com.sa/offers',
  evidence: 'Annual 4,999',
  confidence: 'high',
  ...changes,
});

function setup() {
  const store = new MemoryDiscoveryStore();
  store.gyms = [{ gymId: 'ft', nameEn: 'Fitness Time', nameAr: 'وقت اللياقة', cities: ['Riyadh'] }];
  store.plans = [{ planId: 'ft12', gymId: 'ft', months: 12, price: 6029 }];
  const scout = new ScriptedWebScout();
  const places = new FakePlaceFinder();
  const clock = new FixedClock(new Date('2026-11-20T09:00:00.000Z'));
  const service = new DiscoveryService(store, scout, places, clock, config);
  return { store, scout, places, service };
}

async function runOnce(service: DiscoveryService, store: MemoryDiscoveryStore): Promise<void> {
  const runId = await store.startRun('MANUAL', new Date());
  await service.run(runId);
}

describe('DiscoveryService.run', () => {
  it('searches every city and saves what needs review, once', async () => {
    const { service, store, scout } = setup();
    scout.findings = [
      finding(),
      finding({ sourceUrl: 'https://other.example/same-offer' }),
      finding({ gymName: 'Arena', city: 'Jeddah', kind: 'PRICE', price: 9143, endsOn: null }),
    ];
    await runOnce(service, store);
    expect(scout.requests.map((request) => request.city)).toEqual(['Riyadh', 'Jeddah']);
    expect(scout.requests[0]).toMatchObject({ maxSearches: 4, knownGyms: ['Fitness Time'] });
    expect(store.items.map((item) => item.kind)).toEqual(['OFFER', 'NEW_GYM']);
    expect(store.runsList[0]).toMatchObject({ searches: 4, found: 3, added: 2, error: null });

    await runOnce(service, store); // same findings tomorrow: nothing new
    expect(store.items).toHaveLength(2);
  });

  it('records a failing city and carries on', async () => {
    const { service, store, scout } = setup();
    scout.failWith = new Error('LLM 529: overloaded');
    await runOnce(service, store);
    expect(store.runsList[0]?.error).toContain('Riyadh: LLM 529');
    expect(store.runsList[0]?.finishedAt).not.toBeNull();
  });

  it('runs one search at a time and needs a key', async () => {
    const { service, scout } = setup();
    await service.start('MANUAL');
    await expect(service.start('MANUAL')).rejects.toMatchObject({ code: 'DISCOVERY_RUNNING' });
    scout.enabled = false;
    await expect(service.start('MANUAL')).rejects.toMatchObject({ code: 'AI_NOT_CONFIGURED' });
  });
});

describe('DiscoveryService.approve', () => {
  it('publishes an offer at the plan price as "was"', async () => {
    const { service, store, scout } = setup();
    scout.findings = [finding()];
    await runOnce(service, store);
    await service.approve('d1', 'admin', {});
    expect(store.offers[0]).toMatchObject({ planId: 'ft12', price: 4999, wasPrice: 6029 });
    expect(store.items[0]?.status).toBe('APPROVED');
    await expect(service.approve('d1', 'admin', {})).rejects.toMatchObject({
      code: 'DISCOVERY_CLOSED',
    });
  });

  it('asks for what is missing', async () => {
    const { service, store, scout } = setup();
    scout.findings = [finding({ endsOn: null })];
    await runOnce(service, store);
    await expect(service.approve('d1', 'admin', {})).rejects.toMatchObject({
      code: 'DISCOVERY_INCOMPLETE',
    });
    await service.approve('d1', 'admin', { endsOn: '2026-12-31' });
    expect(store.offers).toHaveLength(1);
  });

  it('lists a new gym at its real place on the map', async () => {
    const { service, store, scout, places } = setup();
    scout.findings = [
      finding({
        gymName: 'Pure Gym',
        kind: 'PRICE',
        price: 1948,
        endsOn: null,
        district: 'Al Rabwah',
      }),
    ];
    await runOnce(service, store);
    await service.approve('d1', 'admin', { gender: 'MEN', nameAr: 'بيور جيم' });
    expect(places.queries).toEqual(['Pure Gym Al Rabwah Riyadh']);
    expect(store.createdGyms[0]).toMatchObject({
      nameAr: 'بيور جيم',
      branch: { gender: 'MEN', placeId: 'place_test_1', district: 'Al Olaya' },
      plan: { months: 12, price: 1948 },
    });
  });

  it('a price for a length the gym lacks becomes a new plan', async () => {
    const { service, store, scout } = setup();
    scout.findings = [finding({ kind: 'PRICE', months: 6, price: 3500, endsOn: null })];
    await runOnce(service, store);
    expect(store.items[0]).toMatchObject({ kind: 'PRICE', planId: null, issue: 'NEW_PLAN' });
    await service.approve('d1', 'admin', {});
    expect(store.addedPlans).toMatchObject([{ gymId: 'ft', months: 6, price: 3500 }]);
  });

  it('rejected items never come back', async () => {
    const { service, store, scout } = setup();
    scout.findings = [finding()];
    await runOnce(service, store);
    await service.reject('d1', 'admin');
    await runOnce(service, store);
    expect(store.items).toHaveLength(1);
    expect(store.items[0]?.status).toBe('REJECTED');
  });
});

describe('DiscoveryService.linkPlaces', () => {
  it('links branches that are not linked yet', async () => {
    const { service, store, places } = setup();
    store.branches = [
      { id: 'b1', district: 'Al Salam', city: 'Riyadh', placeId: null },
      { id: 'b2', district: 'Al Olaya', city: 'Riyadh', placeId: 'already' },
    ];
    expect(await service.linkPlaces('ft')).toEqual({ linked: 2, total: 2 });
    expect(places.queries).toEqual(['Fitness Time Al Salam Riyadh']);
    expect(store.linked).toEqual([{ branchId: 'b1', placeId: 'place_test_1' }]);
    places.enabled = false;
    await expect(service.linkPlaces('ft')).rejects.toMatchObject({ code: 'PLACES_NOT_CONFIGURED' });
  });
});
