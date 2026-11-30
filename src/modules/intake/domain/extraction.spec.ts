import { parseExtraction } from './extraction';

const offer = {
  title: 'National Day offer',
  months: 3,
  branch: null,
  price: 399,
  wasPrice: 599,
  startsOn: '2026-11-20',
  endsOn: '2026-11-30',
  evidence: '3 شهور بـ 399 بدل 599',
  confidence: 'high',
};

describe('parseExtraction', () => {
  it('keeps valid offers and coupons', () => {
    const result = parseExtraction({
      offers: [offer],
      coupons: [
        {
          code: 'FIT20',
          kind: 'PERCENT',
          value: 20,
          startsOn: null,
          endsOn: '2026-12-01',
          evidence: 'use FIT20',
          confidence: 'low',
        },
      ],
      notes: '  price only in image ',
    });
    expect(result.offers).toHaveLength(1);
    expect(result.coupons[0]?.code).toBe('FIT20');
    expect(result.notes).toBe('price only in image');
  });

  it('drops items with wrong types instead of failing everything', () => {
    const result = parseExtraction({
      offers: [offer, { ...offer, price: 'cheap' }, { ...offer, price: -5 }],
      coupons: 'none',
    });
    expect(result.offers).toHaveLength(1);
    expect(result.coupons).toEqual([]);
  });

  it('nulls bad dates and months and defaults confidence to low', () => {
    const [found] = parseExtraction({
      offers: [{ ...offer, endsOn: '30/11', months: 99, confidence: 'certain' }],
    }).offers;
    expect(found).toMatchObject({ endsOn: null, months: null, confidence: 'low' });
  });

  it('survives garbage', () => {
    expect(parseExtraction(null)).toEqual({ offers: [], coupons: [], notes: null });
  });
});
