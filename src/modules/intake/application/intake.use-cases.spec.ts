import { FixedClock } from '../../../common/testing/fixed-clock';
import {
  type IntakeGym,
  type IntakeStore,
  type PausedCoupon,
  type QueuedOffer,
} from '../domain/ports/intake-store';
import { FixedPageReader } from '../testing/fixed-page.reader';
import { ScriptedOfferExtractor } from '../testing/scripted-offer.extractor';
import { IntakeService, sourceOf } from './intake.use-cases';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

class MemoryIntakeStore implements IntakeStore {
  readonly offers: QueuedOffer[] = [];
  readonly coupons: PausedCoupon[] = [];
  gymRow: IntakeGym = {
    gymId: 'g1',
    nameEn: 'Fit',
    nameAr: 'فت',
    plans: [{ planId: 'p12', months: 12, price: 1999, branchDistrict: 'Olaya' }],
  };

  gym(gymId: string): Promise<IntakeGym | null> {
    return Promise.resolve(gymId === 'g1' ? this.gymRow : null);
  }
  plan(planId: string) {
    const plan = this.gymRow.plans.find((row) => row.planId === planId);
    return Promise.resolve(plan === undefined ? null : { ...plan, gymId: 'g1' });
  }
  queueOffer(offer: QueuedOffer): Promise<string> {
    this.offers.push(offer);
    return Promise.resolve(`o${this.offers.length}`);
  }
  addPausedCoupon(coupon: PausedCoupon): Promise<string | null> {
    if (this.coupons.some((row) => row.code === coupon.code)) return Promise.resolve(null);
    this.coupons.push(coupon);
    return Promise.resolve(`c${this.coupons.length}`);
  }
}

function setup() {
  const store = new MemoryIntakeStore();
  const extractor = new ScriptedOfferExtractor();
  const pages = new FixedPageReader('سنة بـ 1499 حتى 15 ديسمبر');
  const clock = new FixedClock(new Date('2026-11-19T12:00:00.000Z'));
  return { store, extractor, pages, service: new IntakeService(store, extractor, pages, clock) };
}

describe('IntakeService.extract', () => {
  it('sends pasted text, page text and the gym plans to the model', async () => {
    const { service, extractor, pages } = setup();
    const result = await service.extract({
      gymId: 'g1',
      text: 'caption',
      url: 'https://fitgym.sa/offers',
      image: null,
    });
    expect(pages.urls).toEqual(['https://fitgym.sa/offers']);
    expect(extractor.requests[0]).toMatchObject({
      gymName: 'Fit (فت)',
      today: '2026-11-19',
      text: 'caption\n\n---\n\nسنة بـ 1499 حتى 15 ديسمبر',
      image: null,
    });
    expect(result.source).toBe('website');
  });

  it('passes a screenshot with its real type', async () => {
    const { service, extractor } = setup();
    const result = await service.extract({
      gymId: 'g1',
      text: null,
      url: null,
      image: { bytes: PNG, size: PNG.length },
    });
    expect(extractor.requests[0]?.image?.type).toBe('image/png');
    expect(result.source).toBe('screenshot');
  });

  it('refuses empty input, non-images, unknown gyms and a missing key', async () => {
    const { service, extractor } = setup();
    const base = { gymId: 'g1', text: null, url: null, image: null };
    await expect(service.extract({ ...base, text: '  ' })).rejects.toMatchObject({
      code: 'INTAKE_EMPTY',
    });
    await expect(
      service.extract({ ...base, image: { bytes: new Uint8Array([1, 2, 3]), size: 3 } }),
    ).rejects.toMatchObject({ code: 'INTAKE_IMAGE_INVALID' });
    await expect(service.extract({ ...base, gymId: 'nope', text: 'x' })).rejects.toMatchObject({
      code: 'GYM_NOT_FOUND',
    });
    await expect(service.extract({ ...base, url: 'ftp://x' })).rejects.toMatchObject({
      code: 'SOURCE_UNREACHABLE',
    });
    extractor.enabled = false;
    await expect(service.extract({ ...base, text: 'x' })).rejects.toMatchObject({
      code: 'AI_NOT_CONFIGURED',
    });
  });
});

describe('IntakeService.queueOffer', () => {
  const input = {
    planId: 'p12',
    title: ' Winter ',
    price: 1499,
    startsAt: new Date('2026-11-19T12:00:00.000Z'),
    endsAt: new Date('2026-12-15T21:00:00.000Z'),
    source: 'instagram' as const,
    confidence: 'high' as const,
  };

  it('queues it for review with the plan\'s real price as "was"', async () => {
    const { service, store } = setup();
    await service.queueOffer(input);
    expect(store.offers[0]).toMatchObject({
      title: 'Winter',
      wasPrice: 1999,
      source: 'ai:instagram',
      confidence: 'high',
    });
  });

  it('applies the offer rules', async () => {
    const { service } = setup();
    await expect(service.queueOffer({ ...input, price: 2500 })).rejects.toMatchObject({
      code: 'OFFER_INVALID',
    });
  });
});

describe('IntakeService.addCoupon', () => {
  const input = {
    gymId: 'g1',
    code: 'fit20',
    kind: 'PERCENT' as const,
    value: 20,
    startsAt: new Date('2026-11-19T12:00:00.000Z'),
    endsAt: new Date('2026-12-01T21:00:00.000Z'),
  };

  it('adds it paused under the normalized code, once', async () => {
    const { service, store } = setup();
    await service.addCoupon(input);
    expect(store.coupons[0]?.code).toBe('FIT20');
    await expect(service.addCoupon(input)).rejects.toMatchObject({ code: 'COUPON_CODE_TAKEN' });
  });

  it('checks the terms', async () => {
    const { service } = setup();
    await expect(service.addCoupon({ ...input, value: 95 })).rejects.toMatchObject({
      code: 'COUPON_TERMS_INVALID',
    });
  });
});

describe('sourceOf', () => {
  it('names the platform', () => {
    expect(sourceOf(new URL('https://www.instagram.com/p/x'), false)).toBe('instagram');
    expect(sourceOf(new URL('https://x.com/fit'), false)).toBe('x');
    expect(sourceOf(null, false)).toBe('text');
  });
});
