/** Words that don't tell gyms apart ("Gym", "نادي", "Fitness"…). */
const NOISE = new Set([
  'gym',
  'gyms',
  'club',
  'clubs',
  'fitness',
  'center',
  'centre',
  'sports',
  'sport',
  'the',
  'نادي',
  'نادى',
  'أندية',
  'اندية',
  'مركز',
  'صالة',
  'جيم',
  'رياضي',
  'الرياضي',
  'للياقة',
  'ladies',
  'women',
  'men',
  'للسيدات',
  'نسائي',
]);

/** Lowercase, Arabic letter forms unified, tashkeel and punctuation removed, noise words dropped. */
export function nameTokens(name: string): string[] {
  const folded = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[ً-ٰٟ]/g, '') // tashkeel
    .replace(/[إأآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return folded.split(' ').filter((token) => token.length > 1 && !NOISE.has(token));
}

export interface KnownGym {
  readonly gymId: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly cities: readonly string[];
}

function overlap(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  const shared = a.filter((token) => setB.has(token)).length;
  return shared / Math.max(a.length, b.length);
}

/**
 * The Wazn gym a finding is about, by name (English or Arabic). Only a clear match counts:
 * a wrong match would put another gym's price on this one, so unsure means "new gym".
 */
export function matchGym(
  finding: { readonly gymName: string; readonly gymNameAr: string | null; readonly city: string },
  gyms: readonly KnownGym[],
): KnownGym | null {
  const names = [finding.gymName, finding.gymNameAr]
    .filter((name): name is string => name !== null)
    .map(nameTokens);
  let best: { gym: KnownGym; score: number } | null = null;
  for (const gym of gyms) {
    const known = [nameTokens(gym.nameEn), nameTokens(gym.nameAr)];
    const score = Math.max(...names.flatMap((name) => known.map((k) => overlap(name, k))));
    if (best === null || score > best.score) best = { gym, score };
  }
  if (best === null || best.score < 0.99) return null;
  const sameCity = best.gym.cities.some(
    (city) => city.toLowerCase() === finding.city.toLowerCase(),
  );
  return sameCity || best.gym.cities.length === 0 ? best.gym : null;
}
