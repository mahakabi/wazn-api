import { OFFER_EXTRACTOR } from '../src/modules/intake/domain/ports/offer-extractor';
import { type ScriptedOfferExtractor } from '../src/modules/intake/testing/scripted-offer.extractor';
import { E2eContext } from './e2e-context';

const GYM = 'seed_gym_pulse';
const CODE = 'E2EAI15';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

interface OfferSuggestion {
  months: number | null;
  planId: string | null;
  planIds: string[];
  issue: string | null;
  startsAt: string;
  endsAt: string | null;
}
interface IntakeBody {
  gymName: string;
  source: string;
  offers: OfferSuggestion[];
  coupons: { code: string; issue: string | null; startsAt: string; endsAt: string }[];
}

function daysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

describe('AI offer intake (e2e)', () => {
  let ctx: E2eContext;
  let admin: string;
  let extractor: ScriptedOfferExtractor;
  const auth = () => ({ Authorization: `Bearer ${admin}` });

  async function cleanup(): Promise<void> {
    await ctx.prisma.offer.deleteMany({ where: { title: { startsWith: 'E2E AI' } } });
    await ctx.prisma.coupon.deleteMany({ where: { code: CODE } });
  }

  beforeAll(async () => {
    ctx = await E2eContext.start();
    await cleanup();
    admin = await ctx.signIn('admin@wazn.local');
    extractor = ctx.app.get(OFFER_EXTRACTOR);
    extractor.answer = {
      offers: [
        {
          title: 'E2E AI winter',
          months: 12,
          branch: null,
          price: 1,
          wasPrice: null,
          startsOn: null,
          endsOn: daysFromNow(20),
          evidence: 'سنة بريال',
          confidence: 'high',
        },
      ],
      coupons: [
        {
          code: 'e2e-ai15',
          kind: 'PERCENT',
          value: 15,
          startsOn: null,
          endsOn: daysFromNow(10),
          evidence: 'كود E2E-AI15',
          confidence: 'low',
        },
      ],
      notes: null,
    };
  });

  afterAll(async () => {
    await cleanup();
    await ctx.stop();
  });

  it('is for admins only', async () => {
    const owner = await ctx.signIn('owner@pulse.test');
    await ctx
      .http()
      .post('/v1/admin/intake/extract')
      .set({ Authorization: `Bearer ${owner}` })
      .send({ gymId: GYM, text: 'x' })
      .expect(403);
  });

  it('reads a screenshot + caption and suggests, saving nothing', async () => {
    const before = await ctx.prisma.offer.count();
    const response = await ctx
      .http()
      .post('/v1/admin/intake/extract')
      .set(auth())
      .field('gymId', GYM)
      .field('text', 'عرض الشتاء')
      .attach('image', PNG, 'post.png')
      .expect(200);
    const body = response.body as IntakeBody;
    expect(body.source).toBe('screenshot');
    expect(body.offers[0]?.months).toBe(12);
    expect(body.offers[0]?.planIds.length).toBeGreaterThan(0);
    expect(body.coupons[0]).toMatchObject({ code: 'E2EAI15', issue: null });
    expect(extractor.requests.at(-1)?.image?.type).toBe('image/png');
    expect(await ctx.prisma.offer.count()).toBe(before);
  });

  it('a reviewed offer joins the review queue, not the site', async () => {
    const extracted = await ctx
      .http()
      .post('/v1/admin/intake/extract')
      .set(auth())
      .send({ gymId: GYM, url: 'https://www.instagram.com/p/abc/' })
      .expect(200);
    const body = extracted.body as IntakeBody;
    const suggestion = body.offers[0];
    const planId = suggestion?.planId ?? suggestion?.planIds[0];
    const queued = await ctx
      .http()
      .post('/v1/admin/intake/offers')
      .set(auth())
      .send({
        planId,
        title: 'E2E AI winter',
        price: 1,
        startsAt: suggestion?.startsAt,
        endsAt: suggestion?.endsAt,
        source: body.source,
        confidence: 'high',
      })
      .expect(201);
    const offer = await ctx.prisma.offer.findUniqueOrThrow({
      where: { id: (queued.body as { offerId: string }).offerId },
      include: { plan: true },
    });
    expect(offer).toMatchObject({ status: 'PENDING_REVIEW', source: 'ai:instagram' });
    expect(offer.wasPrice).toBe(offer.plan.price);

    const pending = await ctx.http().get('/v1/admin/offers?status=PENDING_REVIEW').set(auth());
    expect((pending.body as { id: string }[]).some((row) => row.id === offer.id)).toBe(true);
  });

  it('a coupon is added paused for the gym', async () => {
    const extracted = await ctx
      .http()
      .post('/v1/admin/intake/extract')
      .set(auth())
      .send({ gymId: GYM, text: 'كود E2E-AI15' })
      .expect(200);
    const body = extracted.body as IntakeBody;
    const found = body.coupons[0];
    await ctx
      .http()
      .post('/v1/admin/intake/coupons')
      .set(auth())
      .send({
        gymId: GYM,
        code: found?.code,
        kind: 'PERCENT',
        value: 15,
        startsAt: found?.startsAt,
        endsAt: found?.endsAt,
      })
      .expect(201);
    const coupon = await ctx.prisma.coupon.findFirstOrThrow({ where: { gymId: GYM, code: CODE } });
    expect(coupon.active).toBe(false);
    await ctx
      .http()
      .post('/v1/admin/intake/coupons')
      .set(auth())
      .send({
        gymId: GYM,
        code: CODE,
        kind: 'PERCENT',
        value: 15,
        startsAt: found?.startsAt,
        endsAt: found?.endsAt,
      })
      .expect(409);
  });

  it('says clearly when the AI is off', async () => {
    extractor.enabled = false;
    const response = await ctx
      .http()
      .post('/v1/admin/intake/extract')
      .set(auth())
      .send({ gymId: GYM, text: 'x' })
      .expect(422);
    expect((response.body as { code: string }).code).toBe('AI_NOT_CONFIGURED');
    extractor.enabled = true;
  });
});
