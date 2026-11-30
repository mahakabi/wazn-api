import {
  type Coupon,
  couponDiscount,
  couponProblem,
  couponStatus,
  normalizeCouponCode,
} from './coupon';

const NOW = new Date('2026-11-20T10:00:00Z');

function coupon(overrides: Partial<Coupon> = {}): Coupon {
  return {
    id: 'c1',
    gymId: 'g1',
    code: 'SUMMER25',
    kind: 'PERCENT',
    value: 25,
    maxRedemptions: 10,
    redemptions: 0,
    startsAt: new Date('2026-11-01T00:00:00Z'),
    endsAt: new Date('2026-12-01T00:00:00Z'),
    active: true,
    ...overrides,
  };
}

describe('coupon', () => {
  it('normalizes codes', () => {
    expect(normalizeCouponCode('  summer25 ')).toBe('SUMMER25');
  });

  it('computes percent and amount discounts, capped at the price', () => {
    expect(couponDiscount({ kind: 'PERCENT', value: 25 }, 599)).toBe(149);
    expect(couponDiscount({ kind: 'AMOUNT', value: 100 }, 599)).toBe(100);
    expect(couponDiscount({ kind: 'AMOUNT', value: 900 }, 599)).toBe(599);
  });

  it('reports why a coupon cannot be used', () => {
    expect(couponProblem(null, NOW)).toBe('NOT_FOUND');
    expect(couponProblem(coupon(), NOW)).toBeNull();
    expect(couponProblem(coupon({ active: false }), NOW)).toBe('INACTIVE');
    expect(couponProblem(coupon({ startsAt: new Date('2026-11-21T00:00:00Z') }), NOW)).toBe(
      'NOT_STARTED',
    );
    expect(couponProblem(coupon({ endsAt: NOW }), NOW)).toBe('EXPIRED');
    expect(couponProblem(coupon({ redemptions: 10 }), NOW)).toBe('EXHAUSTED');
    expect(couponProblem(coupon({ maxRedemptions: null, redemptions: 999 }), NOW)).toBeNull();
  });

  it('labels coupons for the portal', () => {
    expect(couponStatus(coupon(), NOW)).toBe('ACTIVE');
    expect(
      couponStatus(
        coupon({
          startsAt: new Date('2026-12-01T00:00:00Z'),
          endsAt: new Date('2027-01-01T00:00:00Z'),
        }),
        NOW,
      ),
    ).toBe('SCHEDULED');
    expect(couponStatus(coupon({ active: false }), NOW)).toBe('PAUSED');
    expect(couponStatus(coupon({ redemptions: 10 }), NOW)).toBe('EXHAUSTED');
  });
});
