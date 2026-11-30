import { type FoundCoupon, type FoundOffer } from './extraction';
import { buildSuggestions, matchPlans, riyadhEndOf, riyadhStartOf } from './suggestions';

const now = new Date('2026-11-19T12:00:00.000Z');
const plans = [
  { planId: 'p-olaya-3', months: 3, price: 599, branchDistrict: 'Al Olaya' },
  { planId: 'p-malqa-3', months: 3, price: 649, branchDistrict: 'Al Malqa' },
  { planId: 'p-olaya-12', months: 12, price: 1999, branchDistrict: 'Al Olaya' },
];

const offer = (changes: Partial<FoundOffer> = {}): FoundOffer => ({
  title: 'Winter offer',
  months: 12,
  branch: null,
  price: 1499,
  wasPrice: 1999,
  startsOn: null,
  endsOn: '2026-12-15',
  evidence: 'سنة بـ 1499',
  confidence: 'high',
  ...changes,
});

const coupon = (changes: Partial<FoundCoupon> = {}): FoundCoupon => ({
  code: 'fit-20',
  kind: 'PERCENT',
  value: 20,
  startsOn: null,
  endsOn: '2026-12-01',
  evidence: 'code FIT-20',
  confidence: 'high',
  ...changes,
});

const suggest = (offers: FoundOffer[], coupons: FoundCoupon[] = []) =>
  buildSuggestions({ offers, coupons, notes: null }, plans, now);

describe('Riyadh dates', () => {
  it('a day starts at 21:00 UTC the evening before and ends a day later', () => {
    expect(riyadhStartOf('2026-12-15').toISOString()).toBe('2026-12-14T21:00:00.000Z');
    expect(riyadhEndOf('2026-12-15').toISOString()).toBe('2026-12-15T21:00:00.000Z');
  });
});

describe('matchPlans', () => {
  it('picks the only plan of that length', () => {
    expect(matchPlans({ months: 12, branch: null }, plans).planId).toBe('p-olaya-12');
  });

  it('leaves the choice to the reviewer when several branches have that length', () => {
    expect(matchPlans({ months: 3, branch: null }, plans)).toEqual({
      planId: null,
      planIds: ['p-olaya-3', 'p-malqa-3'],
    });
  });

  it('uses the branch named in the post', () => {
    expect(matchPlans({ months: 3, branch: 'malqa' }, plans).planId).toBe('p-malqa-3');
  });
});

describe('buildSuggestions', () => {
  it('a clean offer has no issue and runs until the end of its last day', () => {
    const [found] = suggest([offer()]).offers;
    expect(found).toMatchObject({ planId: 'p-olaya-12', issue: null, startsAt: now });
    expect(found?.endsAt?.toISOString()).toBe('2026-12-15T21:00:00.000Z');
  });

  it('flags offers it cannot place or date', () => {
    const [noPlan, noEnd] = suggest([offer({ months: null }), offer({ endsOn: null })]).offers;
    expect(noPlan?.issue).toBe('NO_PLAN');
    expect(noEnd?.issue).toBe('NO_END_DATE');
  });

  it('applies the portal rules (price must be lower than the plan)', () => {
    expect(suggest([offer({ price: 2100 })]).offers[0]?.issue).toBe('PRICE_NOT_LOWER');
  });

  it('cleans coupon codes and checks them', () => {
    const [ok, tooMuch, ended] = suggest(
      [],
      [coupon(), coupon({ value: 95 }), coupon({ endsOn: '2026-11-01' })],
    ).coupons;
    expect(ok).toMatchObject({ code: 'FIT20', issue: null });
    expect(tooMuch?.issue).toBe('PERCENT_RANGE');
    expect(ended?.issue).toBe('ALREADY_ENDED');
  });
});
