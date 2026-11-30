import { parseFindings } from './finding';

const valid = {
  kind: 'PRICE',
  gymName: 'Pure Gym',
  gymNameAr: 'بيور جيم',
  city: 'Riyadh',
  district: 'Al Rabwah',
  gender: 'MEN',
  website: 'https://puregymarabia.com',
  months: 12,
  price: 1948,
  wasPrice: null,
  title: null,
  code: null,
  couponKind: null,
  couponValue: null,
  startsOn: null,
  endsOn: null,
  sourceUrl: 'https://www.argaam.com/ar/article/1',
  evidence: 'بيور جيم 1,948',
  confidence: 'high',
};

describe('parseFindings', () => {
  it('keeps valid findings', () => {
    expect(parseFindings({ findings: [valid] })).toHaveLength(1);
  });

  it('drops findings without a web source or without what their kind needs', () => {
    expect(
      parseFindings({
        findings: [
          { ...valid, sourceUrl: 'javascript:alert(1)' },
          { ...valid, price: null },
          { ...valid, kind: 'COUPON', code: null },
        ],
      }),
    ).toEqual([]);
  });

  it('nulls bad optional fields', () => {
    const [finding] = parseFindings({
      findings: [{ ...valid, gender: 'ANY', endsOn: '15/12', website: 'not a url' }],
    });
    expect(finding).toMatchObject({ gender: null, endsOn: null, website: null });
  });

  it('survives garbage', () => {
    expect(parseFindings('nope')).toEqual([]);
  });
});
