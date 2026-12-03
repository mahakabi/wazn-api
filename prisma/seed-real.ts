import { Gender, GymStatus, type PrismaClient } from '../src/generated/prisma/client';

/**
 * Real gyms with public prices, for the shared site. They are LISTED (prices for comparison,
 * no booking): Wazn doesn't claim a partnership it doesn't have.
 *
 * Prices: annual memberships as published by Argaam (30 June 2026), June list prices without
 * promotions. Only the price is known, so fees and terms are marked unconfirmed. Locations are
 * district-level until each gym is linked to Google Maps (Admin → Gyms → "Link to Google Maps"),
 * which also brings real, licensed photos.
 */

const ARGAAM = 'https://www.argaam.com/ar/article/articledetail/id/1916232';
const VERIFIED_AT = new Date('2026-06-30T09:00:00.000Z');

/** The one bookable gym on a demo site, clearly named as a demo. Keeps the fixture's data. */
export const DEMO_GYM_ID = 'seed_gym_pulse';

interface RealBranch {
  id: string;
  district: string;
  city: string;
  gender: Gender;
  lat: number;
  lng: number;
  /** Where the branch is documented. */
  source: string;
}

interface RealGym {
  id: string;
  nameEn: string;
  nameAr: string;
  website: string | null;
  bioEn: string;
  bioAr: string;
  /** The brand's annual list price (Argaam), applied to each of its branches here. */
  annualPrice: number;
  branches: RealBranch[];
}

const PUREGYM_SITE = 'https://ksa.puregymarabia.com/en-gb/gyms/riyadh-al-rabwah-man';

export const REAL_GYMS: RealGym[] = [
  {
    id: 'real_gym_fitness_time',
    nameEn: 'Fitness Time',
    nameAr: 'وقت اللياقة',
    website: 'https://www.fitnesstime.com.sa',
    bioEn: "Saudi Arabia's largest gym network, run by Leejam Sports.",
    bioAr: 'أكبر شبكة أندية رياضية في المملكة، تديرها شركة ليجام للرياضة.',
    annualPrice: 6029,
    branches: [
      {
        id: 'real_branch_fitness_time_salam',
        district: 'Al Salam',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.703,
        lng: 46.805,
        source:
          'https://www.fitnesstime.com.sa/en-us/media/news/fitness-time-accelerates-community-centered-growth-with-two-new-locations-in-riyadhs-al-salam-district',
      },
      {
        id: 'real_branch_fitness_time_manar',
        district: 'Al Manar',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.7352,
        lng: 46.8045,
        source: 'https://www.fresha.com/lp/en/bt/gym-and-fitness/in/sa-riyadh/حي-المنار',
      },
      {
        id: 'real_branch_fitness_time_maather_ladies',
        district: 'Al Maather',
        city: 'Riyadh',
        gender: Gender.WOMEN,
        lat: 24.6642,
        lng: 46.6702,
        source:
          'https://gymnation.com/blogs/leejam-expands-in-saudi-arabia-with-new-fitness-time-centers-in-riyadh-and-al-qatif',
      },
    ],
  },
  {
    id: 'real_gym_fitness_time_plus',
    nameEn: 'Fitness Time Plus',
    nameAr: 'وقت اللياقة بلس',
    website: 'https://fitnesstime.com.sa/en-us/gym-brands/fitness-time-plus',
    bioEn: "Leejam's premium clubs, for members aged 25 and over.",
    bioAr: 'أندية ليجام الفاخرة، للأعضاء من عمر 25 سنة وفوق.',
    // Argaam gives a 12,644 - 15,722 range; the lower end is shown.
    annualPrice: 12644,
    branches: [
      {
        id: 'real_branch_fitness_time_plus_rabi',
        district: 'Ar Rabi',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.7925,
        lng: 46.6628,
        source: 'https://redirect.foursquare.com/fitnesst5423625',
      },
    ],
  },
  {
    id: 'real_gym_fitness_time_xpress',
    nameEn: 'Fitness Time Xpress',
    nameAr: 'وقت اللياقة إكسبرس',
    website: 'https://www.fitnesstime.com.sa',
    bioEn: 'Low-cost Fitness Time gyms, without pools.',
    bioAr: 'أندية وقت اللياقة الاقتصادية، بدون مسابح.',
    annualPrice: 1899,
    branches: [
      {
        id: 'real_branch_fitness_time_xpress_marwah',
        district: 'Al Marwah',
        city: 'Riyadh',
        gender: Gender.WOMEN,
        lat: 24.5598,
        lng: 46.6611,
        source: 'https://www.arabnews.pk/node/1885901',
      },
    ],
  },
  {
    id: 'real_gym_golds_gym',
    nameEn: "Gold's Gym",
    nameAr: 'جولدز جيم',
    website: null,
    bioEn: "Gold's Gym clubs in Saudi Arabia.",
    bioAr: 'أندية جولدز جيم في المملكة.',
    annualPrice: 4399,
    branches: [
      {
        id: 'real_branch_golds_maather',
        district: 'Al Maather',
        city: 'Riyadh',
        gender: Gender.WOMEN,
        lat: 24.6705,
        lng: 46.6635,
        source: 'https://saib.com.sa/en/golds-gym-0',
      },
    ],
  },
  {
    id: 'real_gym_body_masters',
    nameEn: 'Body Masters',
    nameAr: 'بودي ماسترز',
    website: null,
    bioEn: 'Body Masters Premium: full-service clubs across the Kingdom.',
    bioAr: 'بودي ماسترز بريميوم: أندية متكاملة الخدمات في أنحاء المملكة.',
    annualPrice: 6380,
    branches: [
      {
        id: 'real_branch_body_masters_sahafa',
        district: 'Al Sahafa',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.8035,
        lng: 46.6395,
        source: 'https://www.capsulaa.sa/saudi-arabia-services/',
      },
    ],
  },
  {
    id: 'real_gym_body_masters_express',
    nameEn: 'Body Masters Express',
    nameAr: 'بودي ماسترز إكسبرس',
    website: null,
    bioEn: 'The gym-floor-only Body Masters format.',
    bioAr: 'صيغة بودي ماسترز المخصّصة للصالة الرياضية فقط.',
    annualPrice: 4790,
    branches: [
      {
        id: 'real_branch_body_masters_express_rimal',
        district: 'Al Rimal',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.865,
        lng: 46.83,
        source: 'https://www.fresha.com/lp/da/bt/træningscenter/sa-riyadh',
      },
    ],
  },
  {
    id: 'real_gym_puregym',
    nameEn: 'PureGym',
    nameAr: 'بيور جيم',
    website: 'https://ksa.puregymarabia.com',
    bioEn: 'Low-cost gyms with separate clubs for men and women.',
    bioAr: 'أندية اقتصادية بفروع منفصلة للرجال والنساء.',
    annualPrice: 1948,
    // Exact pins from the gym's own site.
    branches: [
      {
        id: 'real_branch_puregym_rabwah',
        district: 'Al Rabwah',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.68584,
        lng: 46.77546,
        source: PUREGYM_SITE,
      },
      {
        id: 'real_branch_puregym_munsiyah_woman',
        district: 'Al Munsiyah',
        city: 'Riyadh',
        gender: Gender.WOMEN,
        lat: 24.82393,
        lng: 46.77875,
        source: PUREGYM_SITE,
      },
      {
        id: 'real_branch_puregym_nasim_man',
        district: 'An Nasim',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.7512,
        lng: 46.82215,
        source: PUREGYM_SITE,
      },
      {
        id: 'real_branch_puregym_yasmin_man',
        district: 'Al Yasmin',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.80422,
        lng: 46.65371,
        source: PUREGYM_SITE,
      },
      {
        id: 'real_branch_puregym_aziziyah_woman',
        district: 'Al Aziziyah',
        city: 'Riyadh',
        gender: Gender.WOMEN,
        lat: 24.57726,
        lng: 46.74942,
        source: PUREGYM_SITE,
      },
    ],
  },
  {
    id: 'real_gym_optimo',
    nameEn: 'Optimo',
    nameAr: 'أوبتيمو',
    website: null,
    bioEn: 'Premium clubs in Riyadh with HIIT, core training and water sports.',
    bioAr: 'أندية فاخرة في الرياض فيها تمارين HIIT والتمارين الأساسية والرياضات المائية.',
    annualPrice: 11960,
    branches: [
      {
        id: 'real_branch_optimo_nakheel_men',
        district: 'An Nakheel',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.7468,
        lng: 46.6452,
        source: 'https://www.fresha.com/lp/en/bt/gym-and-fitness/in/sa-riyadh/an-nakheel',
      },
    ],
  },
  {
    id: 'real_gym_arena',
    nameEn: 'Arena',
    nameAr: 'أرينا',
    website: null,
    bioEn: 'Functional training and martial arts clubs.',
    bioAr: 'أندية للتدريب الوظيفي والفنون القتالية.',
    annualPrice: 9143,
    branches: [
      {
        id: 'real_branch_arena_maather_women',
        district: 'Al Maather',
        city: 'Riyadh',
        gender: Gender.WOMEN,
        lat: 24.6768,
        lng: 46.6548,
        source:
          'https://tickets.jarir.com/sa-en/experiences/jeddah/health-and-fitness/arena-women-martial-arts-for-everyone',
      },
    ],
  },
  {
    id: 'real_gym_bfit',
    nameEn: 'B_FIT',
    nameAr: 'بي فت',
    website: null,
    bioEn: 'Tech-enabled clubs by ARMAH Sports.',
    bioAr: 'أندية ذكية من شركة أرمـاه للرياضة.',
    annualPrice: 6498,
    branches: [
      {
        id: 'real_branch_bfit_munsiyah_women',
        district: 'Al Munsiyah',
        city: 'Riyadh',
        gender: Gender.WOMEN,
        lat: 24.8152,
        lng: 46.7968,
        source:
          'https://gymnation.com/blogs/armah-sports-fuels-fitness-revolution-with-b_fit-club-launches-in-riyadh',
      },
    ],
  },
  {
    id: 'real_gym_in2fitness',
    nameEn: 'iN2Fitness',
    nameAr: 'إن تو فتنس',
    website: null,
    bioEn: 'A fast-growing, affordable Saudi gym chain.',
    bioAr: 'سلسلة أندية سعودية اقتصادية وسريعة النمو.',
    annualPrice: 2404,
    branches: [
      {
        id: 'real_branch_in2fitness_salam_men',
        district: 'Al Salam',
        city: 'Riyadh',
        gender: Gender.MEN,
        lat: 24.7135,
        lng: 46.8168,
        source:
          'https://magicpin.com/saudi-arabia/Riyadh/Al-Naseem-Riyadh/Fitness/In2fitness-Al-Salam-Men/store/22a5087',
      },
    ],
  },
];

/** Removes every fixture gym except the demo one, with everything that points at them. */
async function pruneFixtureGyms(prisma: PrismaClient, keep: readonly string[]): Promise<void> {
  const gyms = await prisma.gym.findMany({
    where: { id: { notIn: [...keep] } },
    select: { id: true, branches: { select: { id: true, plans: { select: { id: true } } } } },
  });
  const gymIds = gyms.map((gym) => gym.id);
  if (gymIds.length === 0) return;
  const branchIds = gyms.flatMap((gym) => gym.branches.map((branch) => branch.id));
  const planIds = gyms.flatMap((gym) => gym.branches.flatMap((b) => b.plans.map((p) => p.id)));
  const staffUsers = await prisma.staff.findMany({
    where: { gymId: { in: gymIds } },
    select: { userId: true },
  });
  const staffUserIds = staffUsers.map((row) => row.userId);

  await prisma.$transaction([
    prisma.report.deleteMany({
      where: { OR: [{ branchId: { in: branchIds } }, { booking: { planId: { in: planIds } } }] },
    }),
    prisma.booking.deleteMany({ where: { planId: { in: planIds } } }),
    prisma.invoice.deleteMany({ where: { gymId: { in: gymIds } } }),
    prisma.coupon.deleteMany({ where: { gymId: { in: gymIds } } }),
    prisma.offer.deleteMany({ where: { planId: { in: planIds } } }),
    prisma.plan.deleteMany({ where: { id: { in: planIds } } }),
    prisma.savedGym.deleteMany({ where: { branchId: { in: branchIds } } }),
    prisma.staff.deleteMany({ where: { gymId: { in: gymIds } } }),
    prisma.gymPost.deleteMany({ where: { gymId: { in: gymIds } } }),
    prisma.gymFollow.deleteMany({ where: { gymId: { in: gymIds } } }),
    prisma.gymDailyStat.deleteMany({ where: { gymId: { in: gymIds } } }),
    prisma.partnerRequest.updateMany({ where: { gymId: { in: gymIds } }, data: { gymId: null } }),
    prisma.branch.deleteMany({ where: { id: { in: branchIds } } }),
    prisma.gym.deleteMany({ where: { id: { in: gymIds } } }),
    // Their fixture staff accounts go too (they have no gym left).
    prisma.refreshToken.deleteMany({
      where: { userId: { in: staffUserIds }, user: { staff: { none: {} } } },
    }),
    prisma.user.deleteMany({
      where: { id: { in: staffUserIds }, role: 'GYM_STAFF', staff: { none: {} } },
    }),
  ]);
}

async function upsertRealGym(prisma: PrismaClient, gym: RealGym): Promise<void> {
  const data = {
    nameEn: gym.nameEn,
    nameAr: gym.nameAr,
    status: GymStatus.LISTED,
    website: gym.website,
    bioEn: gym.bioEn,
    bioAr: gym.bioAr,
    // Listed gyms show no cover of their own (Google photos or the gym itself add them).
    coverUrl: null,
  };
  await prisma.gym.upsert({ where: { id: gym.id }, create: { id: gym.id, ...data }, update: data });
  for (const real of gym.branches) await upsertRealBranch(prisma, gym, real);
}

async function upsertRealBranch(
  prisma: PrismaClient,
  gym: RealGym,
  real: RealBranch,
): Promise<void> {
  const { id: branchId, district, city, gender, lat, lng } = real;
  const branch = { district, city, gender, lat, lng };
  await prisma.branch.upsert({
    where: { id: branchId },
    // Keep a Google Maps link (placeId, exact pin, address) made after seeding.
    create: { id: branchId, gymId: gym.id, ...branch },
    update: {
      gymId: gym.id,
      district: branch.district,
      city: branch.city,
      gender: branch.gender,
      photos: [],
    },
  });
  const planId = `${branchId}_m12`;
  const plan = {
    branchId,
    months: 12,
    price: gym.annualPrice,
    renewalPrice: gym.annualPrice,
    joiningFee: 0,
    freezeDays: 0,
    refundDays: 0,
    sourceUrl: ARGAAM,
    termsKnown: false,
    verifiedAt: VERIFIED_AT,
  };
  await prisma.plan.upsert({
    where: { id: planId },
    create: { id: planId, ...plan },
    update: plan,
  });
}

/** The shared-site dataset: one clearly-named demo gym to book, and real gyms to compare. */
export async function seedReal(prisma: PrismaClient): Promise<void> {
  await pruneFixtureGyms(prisma, [DEMO_GYM_ID, ...REAL_GYMS.map((gym) => gym.id)]);
  // The test fixtures' designed posts and banners (offer graphics, reels) never show on the
  // shared site: gyms post their own photos from the portal.
  await prisma.gymPost.deleteMany({ where: { id: { startsWith: 'seed_post_' } } });
  await prisma.gym.updateMany({
    where: { coverUrl: { startsWith: '/media/covers/' } },
    data: { coverUrl: null },
  });
  // The fixture offer was named after a season; on the shared site it reads plainly.
  await prisma.offer.updateMany({
    where: { title: { contains: 'winter', mode: 'insensitive' } },
    data: { title: '3-month offer' },
  });
  await prisma.gym.update({
    where: { id: DEMO_GYM_ID },
    data: {
      nameEn: 'Wazn Demo Gym',
      nameAr: 'نادي وزن التجريبي',
      instagram: null,
      // No designed banner: the gym page shows a wash of the gym's colour instead.
      coverUrl: null,
      bioEn: 'A demo gym for trying Wazn end to end: book, pay (test card), and check in.',
      bioAr: 'نادٍ تجريبي لتجربة وزن من البداية للنهاية: احجز وادفع ببطاقة تجريبية وسجّل الدخول.',
    },
  });
  // The demo gym isn't a real place: drop any Google Maps link (the fixture restores its pins).
  await prisma.branch.updateMany({
    where: { gymId: DEMO_GYM_ID },
    data: { placeId: null, address: null },
  });
  for (const gym of REAL_GYMS) await upsertRealGym(prisma, gym);
}
