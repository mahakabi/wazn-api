import { matchGym, nameTokens } from './gym-match';

const gyms = [
  { gymId: 'ft', nameEn: 'Fitness Time', nameAr: 'وقت اللياقة', cities: ['Riyadh'] },
  { gymId: 'gg', nameEn: "Gold's Gym", nameAr: 'جولدز جيم', cities: ['Riyadh'] },
  { gymId: 'bm', nameEn: 'Body Masters Express', nameAr: 'بودي ماسترز إكسبرس', cities: [] },
];
const find = (gymName: string, gymNameAr: string | null = null, city = 'Riyadh') =>
  matchGym({ gymName, gymNameAr, city }, gyms)?.gymId ?? null;

describe('nameTokens', () => {
  it('drops noise words and folds Arabic letter forms', () => {
    expect(nameTokens("Gold's GYM")).toEqual(['gold']);
    expect(nameTokens('نادي إكسبرس')).toEqual(['اكسبرس']);
  });
});

describe('matchGym', () => {
  it('matches by English or Arabic name', () => {
    expect(find('FITNESS TIME')).toBe('ft');
    expect(find('Unknown', 'وقت اللياقة')).toBe('ft');
    expect(find('Golds Gym')).toBe(null); // "golds" ≠ "gold": unsure means new
    expect(find("Gold's Gym Riyadh".replace(' Riyadh', ''))).toBe('gg');
  });

  it('keeps sub-brands apart', () => {
    expect(find('Fitness Time Plus')).toBe(null);
    expect(find('Body Masters')).toBe(null);
  });

  it('needs the same city unless the gym has no branches yet', () => {
    expect(find('Fitness Time', null, 'Jeddah')).toBe(null);
    expect(find('Body Masters Express', null, 'Dammam')).toBe('bm');
  });
});
