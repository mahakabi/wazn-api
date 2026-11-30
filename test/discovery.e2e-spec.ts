import { PLACE_FINDER } from '../src/common/domain/place-finder';
import { type FakePlaceFinder } from '../src/common/testing/fake-place.finder';
import { type Finding } from '../src/modules/discovery/domain/finding';
import { WEB_SCOUT } from '../src/modules/discovery/domain/ports/web-scout';
import { type ScriptedWebScout } from '../src/modules/discovery/testing/scripted-web.scout';
import { E2eContext } from './e2e-context';

const NEW_GYM = 'E2E Discovered Gym';

interface Item {
  id: string;
  kind: string;
  gymId: string | null;
  planId: string | null;
  gymName: string;
  issue: string | null;
  status: string;
}
interface Runs {
  enabled: boolean;
  runs: { id: string; finishedAt: string | null; added: number; error: string | null }[];
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

const base: Finding = {
  kind: 'OFFER',
  gymName: 'Flow Fitness',
  gymNameAr: null,
  city: 'Riyadh',
  district: 'Al Malqa',
  gender: null,
  website: null,
  months: 12,
  price: 1799,
  wasPrice: 2176,
  title: 'E2E discovered offer',
  code: null,
  couponKind: null,
  couponValue: null,
  startsOn: null,
  endsOn: daysFromNow(20),
  sourceUrl: 'https://flow.example/offers',
  evidence: 'Annual 1,799 instead of 2,176',
  confidence: 'high',
};

describe('AI discovery (e2e)', () => {
  let ctx: E2eContext;
  let admin: string;
  let scout: ScriptedWebScout;
  let places: FakePlaceFinder;
  const auth = () => ({ Authorization: `Bearer ${admin}` });

  async function cleanup(): Promise<void> {
    await ctx.prisma.discovery.deleteMany({});
    await ctx.prisma.discoveryRun.deleteMany({});
    await ctx.prisma.offer.deleteMany({ where: { title: { startsWith: 'E2E discovered' } } });
    const gyms = await ctx.prisma.gym.findMany({ where: { nameEn: NEW_GYM } });
    const ids = gyms.map((gym) => gym.id);
    await ctx.prisma.plan.deleteMany({ where: { branch: { gymId: { in: ids } } } });
    await ctx.prisma.branch.deleteMany({ where: { gymId: { in: ids } } });
    await ctx.prisma.gym.deleteMany({ where: { id: { in: ids } } });
    await ctx.prisma.branch.updateMany({
      where: { id: 'seed_branch_flow_malqa' },
      data: { placeId: null, address: null },
    });
  }

  async function runAndWait(): Promise<void> {
    await ctx.http().post('/v1/admin/discoveries/run').set(auth()).expect(202);
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const response = await ctx.http().get('/v1/admin/discoveries/runs').set(auth());
      if ((response.body as Runs).runs.every((run) => run.finishedAt !== null)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('run did not finish');
  }

  async function pending(): Promise<Item[]> {
    const response = await ctx.http().get('/v1/admin/discoveries').set(auth()).expect(200);
    return response.body as Item[];
  }

  beforeAll(async () => {
    ctx = await E2eContext.start();
    await cleanup();
    admin = await ctx.signIn('admin@wazn.local');
    scout = ctx.app.get(WEB_SCOUT);
    places = ctx.app.get(PLACE_FINDER);
    scout.findings = [
      base,
      { ...base, gymName: NEW_GYM, kind: 'PRICE', price: 3000, endsOn: null, gender: 'WOMEN' },
      { ...base, sourceUrl: 'https://elsewhere.example', evidence: 'Same offer, other page' },
    ];
  });

  afterAll(async () => {
    await cleanup();
    await ctx.stop();
  });

  it('is for admins only', async () => {
    const owner = await ctx.signIn('owner@pulse.test');
    await ctx
      .http()
      .post('/v1/admin/discoveries/run')
      .set({ Authorization: `Bearer ${owner}` })
      .expect(403);
  });

  it('searches, matches known gyms, and queues each finding once', async () => {
    await runAndWait();
    const items = await pending();
    expect(items.map((item) => item.kind).sort()).toEqual(['NEW_GYM', 'OFFER']);
    expect(items.find((item) => item.kind === 'OFFER')).toMatchObject({
      gymId: 'seed_gym_flow',
      planId: 'seed_branch_flow_malqa_m12',
      issue: null,
    });
    const runs = await ctx.http().get('/v1/admin/discoveries/runs').set(auth());
    const runId = (runs.body as Runs).runs[0]?.id ?? '';
    const log = await ctx
      .http()
      .get(`/v1/admin/discoveries/runs/${runId}/log`)
      .set(auth())
      .expect(200);
    const types = (log.body as { finished: boolean; events: { type: string }[] }).events.map(
      (event) => event.type,
    );
    expect(types).toEqual(expect.arrayContaining(['city', 'search', 'pages', 'found', 'done']));
    const later = await ctx
      .http()
      .get(`/v1/admin/discoveries/runs/${runId}/log?after=${types.length}`)
      .set(auth());
    expect(later.body).toMatchObject({ finished: true, events: [] });
    await runAndWait(); // nothing new the second time
    expect(await pending()).toHaveLength(2);
  });

  it('nothing goes live before approval; approving publishes the offer', async () => {
    const offer = (await pending()).find((item) => item.kind === 'OFFER');
    if (offer === undefined) throw new Error('no offer');
    expect(await ctx.prisma.offer.count({ where: { title: 'E2E discovered offer' } })).toBe(0);
    await ctx
      .http()
      .post(`/v1/admin/discoveries/${offer.id}/approve`)
      .set(auth())
      .send({})
      .expect(200);
    const live = await ctx.prisma.offer.findFirstOrThrow({
      where: { title: 'E2E discovered offer' },
    });
    expect(live).toMatchObject({ status: 'LIVE', source: 'ai:web', wasPrice: 2176, price: 1799 });
    await ctx
      .http()
      .post(`/v1/admin/discoveries/${offer.id}/approve`)
      .set(auth())
      .send({})
      .expect(409);
  });

  it('a new gym is listed for comparison at its Google Maps place', async () => {
    const gym = (await pending()).find((item) => item.kind === 'NEW_GYM');
    if (gym === undefined) throw new Error('no new gym');
    await ctx
      .http()
      .post(`/v1/admin/discoveries/${gym.id}/approve`)
      .set(auth())
      .send({ nameAr: 'نادي مكتشف' })
      .expect(200);
    const created = await ctx.prisma.gym.findFirstOrThrow({
      where: { nameEn: NEW_GYM },
      include: { branches: { include: { plans: true } } },
    });
    expect(created).toMatchObject({ status: 'LISTED', nameAr: 'نادي مكتشف' });
    expect(created.branches[0]).toMatchObject({ gender: 'WOMEN', placeId: 'place_test_1' });
    expect(created.branches[0]?.plans[0]).toMatchObject({
      months: 12,
      price: 3000,
      termsKnown: false,
      sourceUrl: 'https://flow.example/offers',
    });
  });

  it('links a gym to Google Maps and serves its photos with attribution', async () => {
    const linked = await ctx
      .http()
      .post('/v1/admin/discoveries/link-places/seed_gym_flow')
      .set(auth())
      .expect(200);
    expect(linked.body).toEqual({ linked: 1, total: 1 });
    const photos = await ctx.http().get('/v1/gyms/seed_gym_flow/photos').expect(200);
    expect(photos.body).toEqual([
      { url: 'https://photos.example/1.jpg', attribution: 'A. Visitor', attributionUrl: null },
    ]);
    const cover = await ctx.http().get('/v1/gyms/seed_gym_flow/cover').expect(302);
    expect(cover.headers.location).toBe('https://photos.example/1.jpg');
    places.photoList = [];
    await ctx.http().get('/v1/gyms/seed_gym_lumina/cover').expect(404);
  });
});
