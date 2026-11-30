import { PostType } from '../src/generated/prisma/client';

/**
 * Gym public profiles for local development: brand color, bio, cover and posts.
 * Media files live in public/media and are served by the API at /media/…
 */
export interface SeedPost {
  slug: string;
  type: PostType;
  captionEn: string;
  captionAr: string;
  views: number;
  daysAgo: number;
}

export interface SeedProfile {
  gymId: string;
  slug: string;
  brandColor: string;
  instagram: string;
  bioEn: string;
  bioAr: string;
  posts: SeedPost[];
}

const reel = (
  slug: string,
  captionEn: string,
  captionAr: string,
  views: number,
  daysAgo: number,
): SeedPost => ({ slug, type: PostType.REEL, captionEn, captionAr, views, daysAgo });

const photo = (
  slug: string,
  captionEn: string,
  captionAr: string,
  views: number,
  daysAgo: number,
): SeedPost => ({ slug, type: PostType.PHOTO, captionEn, captionAr, views, daysAgo });

export const SEED_PROFILES: SeedProfile[] = [
  {
    gymId: 'seed_gym_pulse',
    slug: 'pulse',
    brandColor: '#FF5A36',
    instagram: 'pulsefitness.sa',
    bioEn:
      'Strength and conditioning in north Riyadh. Open 24/7 with 500 m² of free weights and daily CrossFit-style classes.',
    bioAr:
      'قوة ولياقة في شمال الرياض. مفتوح 24 ساعة، مع 500 م² للأوزان الحرة وحصص يومية بأسلوب الكروسفت.',
    posts: [
      reel('legday', 'Leg day is not optional 🦵', 'يوم الأرجل مو اختياري 🦵', 12400, 1),
      photo(
        'offer',
        'Winter offer: 3 months for 599 SAR',
        'عرض الشتاء: 3 شهور بـ 599 ريال',
        8300,
        2,
      ),
      reel('crossfit', 'WOD at 6 AM, every day', 'تمرين اليوم الساعة 6 الصبح، كل يوم', 9100, 4),
      photo('open247', 'We never close', 'ما نقفل أبدًا', 4100, 6),
      reel('coach', 'Meet Coach Fahad', 'تعرّف على الكوتش فهد', 15200, 9),
      photo(
        'floor',
        'The new free-weights floor is open',
        'افتتحنا منطقة الأوزان الحرة الجديدة',
        6700,
        12,
      ),
    ],
  },
  {
    gymId: 'seed_gym_lumina',
    slug: 'lumina',
    brandColor: '#C86DD7',
    instagram: 'lumina.ladies',
    bioEn: 'A ladies-only club with Pilates, spin and a calm recovery spa. Female coaches only.',
    bioAr: 'نادي نسائي بالكامل: بيلاتس وسبين وسبا للاستشفاء، والمدربات كلهن نساء.',
    posts: [
      reel(
        'pilates',
        'Mat & reformer, all levels',
        'بيلاتس على الأرض والريفورمر لكل المستويات',
        7600,
        1,
      ),
      reel('spin', 'Spin night every Thursday', 'سهرة سبين كل خميس', 5400, 3),
      photo('spa', 'Recover in our new spa', 'استشفي في السبا الجديد', 3900, 5),
      photo('ladies', 'Your space, your pace', 'مساحتك ووتيرتك', 2800, 8),
    ],
  },
  {
    gymId: 'seed_gym_ironyard',
    slug: 'ironyard',
    brandColor: '#8A9BA8',
    instagram: 'ironyard.ruh',
    bioEn: "Riyadh's old-school bodybuilding gym since 2009. Heavy iron, no frills.",
    bioAr: 'نادي كمال أجسام كلاسيكي في الرياض من 2009. حديد ثقيل وبدون تعقيد.',
    posts: [
      reel('heavy', 'Heavy iron only', 'حديد ثقيل وبس', 6100, 2),
      photo('bench', 'New bench PR: 180 kg', 'رقم جديد في البنش: 180 كجم', 4400, 7),
      photo('since', 'Lifting since 2009', 'نرفع من 2009', 2100, 15),
    ],
  },
  {
    gymId: 'seed_gym_core',
    slug: 'core',
    brandColor: '#F2B544',
    instagram: 'corestudio.sa',
    bioEn: 'Boutique studio for women: reformer Pilates and barre in small groups of six.',
    bioAr: 'استوديو بوتيك للنساء: بيلاتس ريفورمر وبار في مجموعات صغيرة من 6.',
    posts: [
      reel('reformer', 'Small groups, big results', 'مجموعات صغيرة ونتائج كبيرة', 3300, 2),
      photo('barre', 'Barre: sculpt & tone', 'البار: نحت وشد', 1900, 6),
      photo('studio', 'Our new studio is open', 'افتتحنا الاستوديو الجديد', 2500, 10),
    ],
  },
  {
    gymId: 'seed_gym_flow',
    slug: 'flow',
    brandColor: '#3BA7F5',
    instagram: 'flowfitness.sa',
    bioEn: 'Functional training and yoga for women. Move better every day.',
    bioAr: 'تمارين وظيفية ويوغا للنساء. تحرّكي أفضل كل يوم.',
    posts: [
      reel('hiit', '30 minutes. All in.', '30 دقيقة بكل طاقتك', 8800, 1),
      reel('yoga', 'Sunrise yoga, Saturdays at 7', 'يوغا الشروق كل سبت الساعة 7', 4700, 4),
      photo('functional', 'Functional training, done right', 'تمارين وظيفية صح', 3100, 7),
      photo('offer', 'Our best yearly price of the season', 'أفضل سعر سنوي هالموسم', 5200, 9),
    ],
  },
  {
    gymId: 'seed_gym_summit',
    slug: 'summit',
    brandColor: '#6C63FF',
    instagram: 'summitgym.sa',
    bioEn: 'A family-friendly gym with a 25 m pool, kids area and 40+ weekly classes.',
    bioAr: 'نادي عائلي فيه مسبح 25 متر ومنطقة للأطفال وأكثر من 40 حصة أسبوعيًا.',
    posts: [
      reel('family', 'Train together', 'تمرّنوا مع بعض', 6900, 1),
      photo('pool', 'Swim lessons for all ages', 'دروس سباحة لكل الأعمار', 3600, 3),
      photo('offer', '6 months for 1,499 SAR', '6 شهور بـ 1,499 ريال', 7400, 5),
      reel('classes', '40+ classes every week', 'أكثر من 40 حصة كل أسبوع', 5100, 8),
    ],
  },
  {
    gymId: 'seed_gym_nour',
    slug: 'nour',
    brandColor: '#F472B6',
    instagram: 'nourwellness',
    bioEn: 'Wellness for women: yoga, nutrition coaching and a sauna ritual to recover.',
    bioAr: 'عافية للنساء: يوغا وتدريب غذائي وطقوس ساونا للاستشفاء.',
    posts: [
      reel('yoga', 'Yoga & breath', 'يوغا وتنفّس', 4300, 1),
      photo('nutrition', 'Personal nutrition plans', 'خطط غذائية شخصية', 2600, 4),
      photo('offer', '3 months for 899 SAR', '3 شهور بـ 899 ريال', 5900, 6),
      reel('sauna', 'The sauna ritual', 'طقوس الساونا', 3800, 9),
    ],
  },
  {
    gymId: 'seed_gym_tide',
    slug: 'tide',
    brandColor: '#14B8A6',
    instagram: 'tidefitness.jed',
    bioEn: 'Training by the sea in Jeddah. Mixed gym in Al Rawdah and a ladies branch in Al Shati.',
    bioAr: 'تمرين على البحر في جدة. نادي مختلط في الروضة وفرع للسيدات في الشاطئ.',
    posts: [
      reel('sea', 'Corniche runs every Friday', 'جري على الكورنيش كل جمعة', 5300, 1),
      photo('offer', '6 months for 1,299 SAR', '6 شهور بـ 1,299 ريال', 4100, 3),
      photo(
        'ladies',
        'Our ladies branch is open in Al Shati',
        'افتتحنا فرع السيدات في الشاطئ',
        2900,
        6,
      ),
    ],
  },
  {
    gymId: 'seed_gym_coral',
    slug: 'coral',
    brandColor: '#FB7185',
    instagram: 'coral.ladies',
    bioEn: 'Ladies-only Pilates and strength studio in Al Zahra, Jeddah.',
    bioAr: 'استوديو بيلاتس وقوة للسيدات في الزهراء، جدة.',
    posts: [
      reel('pilates', 'Pilates every day, all levels', 'بيلاتس كل يوم لكل المستويات', 2200, 2),
      photo('studio', 'Our new studio in Al Zahra', 'استوديونا الجديد في الزهراء', 1500, 7),
    ],
  },
  {
    gymId: 'seed_gym_gulf',
    slug: 'gulf',
    brandColor: '#F59E0B',
    instagram: 'gulfstrength',
    bioEn: 'Strength gym in Al Khobar and Dammam. Powerlifting platforms and coached programs.',
    bioAr: 'نادي قوة في الخبر والدمام. منصات رفع أثقال وبرامج بإشراف مدربين.',
    posts: [
      reel('strength', 'Strength first', 'القوة أولًا', 4600, 1),
      photo('dammam', 'Now open in Al Faisaliyah, Dammam', 'افتتحنا في الفيصلية، الدمام', 3300, 4),
      reel(
        'coach',
        'A free PT session with every annual plan',
        'جلسة تدريب شخصي مجانية مع كل اشتراك سنوي',
        3900,
        8,
      ),
    ],
  },
];
