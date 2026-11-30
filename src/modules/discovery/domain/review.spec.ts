import { type Finding } from './finding';
import { reviewFinding } from './review';

const gyms = [{ gymId: 'ft', nameEn: 'Fitness Time', nameAr: 'وقت اللياقة', cities: ['Riyadh'] }];
const plans = [{ planId: 'ft12', gymId: 'ft', months: 12, price: 6029 }];
const today = '2026-11-20';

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
  wasPrice: 6029,
  title: 'National Day',
  code: null,
  couponKind: null,
  couponValue: null,
  startsOn: null,
  endsOn: '2026-12-05',
  sourceUrl: 'https://fitnesstime.com.sa/offers',
  evidence: 'Annual 4,999 SAR',
  confidence: 'high',
  ...changes,
});
const review = (changes: Partial<Finding> = {}) =>
  reviewFinding(finding(changes), gyms, plans, today);

describe('reviewFinding', () => {
  it('turns an offer on a known plan into an OFFER item', () => {
    expect(review()).toMatchObject({ kind: 'OFFER', gymId: 'ft', planId: 'ft12', issue: null });
  });

  it('flags offers that are not lower or have no end', () => {
    expect(review({ price: 6500 })?.issue).toBe('PRICE_NOT_LOWER');
    expect(review({ endsOn: null })?.issue).toBe('NO_END_DATE');
    expect(review({ months: 3 })?.issue).toBe('NO_PLAN');
    expect(review({ kind: 'PRICE', months: 3, endsOn: null })?.issue).toBe('NEW_PLAN');
  });

  it('skips ended offers and unchanged prices', () => {
    expect(review({ endsOn: '2026-11-01' })).toBeNull();
    expect(review({ kind: 'PRICE', price: 6029, endsOn: null })).toBeNull();
  });

  it('reports a changed regular price', () => {
    expect(review({ kind: 'PRICE', price: 6299, endsOn: null })).toMatchObject({
      kind: 'PRICE',
      planId: 'ft12',
      issue: null,
    });
  });

  it('cleans coupon codes', () => {
    expect(
      review({ kind: 'COUPON', code: 'ft-25', couponKind: 'PERCENT', couponValue: 25 }),
    ).toMatchObject({ kind: 'COUPON', code: 'FT25', issue: null });
  });

  it('lists an unknown gym, keeping only a regular price as its plan', () => {
    const offer = review({ gymName: 'Arena Gym' });
    expect(offer).toMatchObject({ kind: 'NEW_GYM', gymId: null, price: null, months: null });
    const price = review({ gymName: 'Arena Gym', kind: 'PRICE', price: 9143, endsOn: null });
    expect(price).toMatchObject({ kind: 'NEW_GYM', price: 9143, months: 12 });
    expect(offer?.fingerprint).toBe(price?.fingerprint); // one item per new gym
  });

  it('fingerprints the same deal the same way, whatever the page', () => {
    expect(review({ sourceUrl: 'https://a.example' })?.fingerprint).toBe(
      review({ sourceUrl: 'https://b.example' })?.fingerprint,
    );
  });
});
