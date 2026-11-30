import { BookingStatus, PaymentMethod, type PrismaClient } from '../src/generated/prisma/client';

/**
 * Demo activity so the gym portal has something to show locally: members who follow gyms,
 * 30 days of page/reel views, and paid bookings (some checked in, one refunded).
 * Deterministic: re-running the seed gives the same numbers.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const DEMO_MEMBERS = 30;
const STATS_DAYS = 30;
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;
/** WZ code alphabet: no 0/O or 1/I (same as the API). */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const FIRST_NAMES = [
  'Sara',
  'Noura',
  'Reem',
  'Lama',
  'Hessa',
  'Maha',
  'Dana',
  'Joud',
  'Ghada',
  'Areej',
  'Fahad',
  'Khalid',
  'Omar',
  'Faisal',
  'Saud',
  'Turki',
  'Nawaf',
  'Yousef',
  'Abdullah',
  'Majed',
  'Rawan',
  'Shahad',
  'Hind',
  'Abeer',
  'Layan',
  'Bader',
  'Rakan',
  'Ziyad',
  'Hamad',
  'Sultan',
];

/** Followers, base daily page views and paid bookings per gym. */
const ACTIVITY: Record<string, { followers: number; views: number; bookings: number }> = {
  seed_gym_pulse: { followers: 26, views: 140, bookings: 12 },
  seed_gym_lumina: { followers: 18, views: 85, bookings: 8 },
  seed_gym_flow: { followers: 15, views: 70, bookings: 7 },
  seed_gym_summit: { followers: 21, views: 110, bookings: 9 },
  seed_gym_nour: { followers: 12, views: 60, bookings: 6 },
  seed_gym_ironyard: { followers: 9, views: 45, bookings: 0 },
  seed_gym_core: { followers: 7, views: 35, bookings: 0 },
  seed_gym_tide: { followers: 16, views: 75, bookings: 7 },
  seed_gym_coral: { followers: 6, views: 30, bookings: 0 },
  seed_gym_gulf: { followers: 11, views: 55, bookings: 5 },
};

/** Small deterministic generator (mulberry32) so demo numbers are stable. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  return Array.from(text).reduce((acc, char) => (Math.imul(acc, 31) + char.charCodeAt(0)) | 0, 7);
}

function riyadhDay(instant: number): Date {
  const local = new Date(instant + RIYADH_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}

/** "0.080" → 80 (thousandths), without going through a float. */
function thousandths(rate: string): number {
  const [whole = '0', fraction = ''] = rate.trim().split('.');
  return Number(whole) * 1000 + Number(fraction.padEnd(3, '0').slice(0, 3));
}

function demoCode(next: () => number): string {
  let code = 'WZ-';
  for (let i = 0; i < 4; i += 1) {
    code += CODE_ALPHABET[Math.floor(next() * CODE_ALPHABET.length)] ?? 'A';
  }
  return code;
}

async function seedMembers(prisma: PrismaClient): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < DEMO_MEMBERS; index += 1) {
    const number = String(index + 1).padStart(2, '0');
    const id = `seed_demo_member_${number}`;
    const data = {
      email: `demo${number}@member.test`,
      phone: `+9665010000${number}`,
      name: FIRST_NAMES[index] ?? `Member ${number}`,
      role: 'MEMBER' as const,
    };
    await prisma.user.upsert({ where: { id }, create: { id, ...data }, update: data });
    ids.push(id);
  }
  return ids;
}

async function seedFollows(prisma: PrismaClient, members: string[]): Promise<void> {
  const now = Date.now();
  for (const [gymId, activity] of Object.entries(ACTIVITY)) {
    const next = random(hash(`${gymId}:follows`));
    for (const userId of members.slice(0, activity.followers)) {
      const createdAt = new Date(now - Math.floor(next() * 60) * DAY_MS);
      await prisma.gymFollow.upsert({
        where: { userId_gymId: { userId, gymId } },
        create: { userId, gymId, createdAt },
        update: { createdAt },
      });
    }
  }
}

async function seedDailyStats(prisma: PrismaClient): Promise<void> {
  const now = Date.now();
  for (const [gymId, activity] of Object.entries(ACTIVITY)) {
    const next = random(hash(`${gymId}:views`));
    for (let back = STATS_DAYS - 1; back >= 0; back -= 1) {
      const day = riyadhDay(now - back * DAY_MS);
      // Weekends (Fri/Sat) are busier; a gentle upward trend over the month.
      const weekend = [5, 6].includes(day.getUTCDay()) ? 1.35 : 1;
      const trend = 0.75 + (0.5 * (STATS_DAYS - back)) / STATS_DAYS;
      const profileViews = Math.round(activity.views * weekend * trend * (0.75 + next() * 0.5));
      const postViews = Math.round(profileViews * (2.5 + next() * 2));
      await prisma.gymDailyStat.upsert({
        where: { gymId_day: { gymId, day } },
        create: { gymId, day, profileViews, postViews },
        update: { profileViews, postViews },
      });
    }
  }
}

async function seedBookings(
  prisma: PrismaClient,
  members: string[],
  defaultCommission: string,
): Promise<void> {
  const now = Date.now();
  for (const [gymId, activity] of Object.entries(ACTIVITY)) {
    if (activity.bookings === 0) continue;
    const gym = await prisma.gym.findUniqueOrThrow({
      where: { id: gymId },
      select: { commissionRate: true, branches: { select: { plans: true } } },
    });
    const plans = gym.branches.flatMap((branch) => branch.plans);
    // Rate in thousandths (e.g. "0.100" → 100) so commission stays exact.
    const rateMilli = thousandths(gym.commissionRate?.toString() ?? defaultCommission);
    const next = random(hash(`${gymId}:bookings`));

    for (let index = 0; index < activity.bookings; index += 1) {
      const plan = plans[Math.floor(next() * plans.length)];
      const userId = members[Math.floor(next() * members.length)];
      if (plan === undefined || userId === undefined) continue;
      // Most check in within a few days; a few recent codes are still open; one cancels.
      const status =
        index === 0
          ? BookingStatus.CANCELLED
          : next() < 0.7
            ? BookingStatus.CONFIRMED
            : BookingStatus.ISSUED;
      const maxDaysAgo = status === BookingStatus.ISSUED ? 5 : 28;
      const paidAt = new Date(now - Math.floor(next() * maxDaysAgo * DAY_MS) - 2 * DAY_MS);
      const confirmedAt =
        status === BookingStatus.CONFIRMED
          ? new Date(Math.min(paidAt.getTime() + (1 + Math.floor(next() * 3)) * DAY_MS, now))
          : null;
      const commissionHalalas = Math.round((plan.price * 100 * rateMilli) / 1000);
      const id = `seed_booking_${gymId.replace('seed_gym_', '')}_${index + 1}`;
      const data = {
        code: demoCode(random(hash(id))),
        userId,
        planId: plan.id,
        lockedPrice: plan.price,
        joiningFee: plan.joiningFee,
        status,
        createdAt: new Date(paidAt.getTime() - 60_000),
        paidAt,
        paymentMethod: [PaymentMethod.MADA, PaymentMethod.APPLE_PAY, PaymentMethod.CARD][index % 3],
        paymentRef: `mock_seed_${id}`,
        expiresAt: new Date(paidAt.getTime() + 7 * DAY_MS),
        confirmedAt,
        commission:
          status === BookingStatus.CONFIRMED ? (commissionHalalas / 100).toFixed(2) : null,
        refundedAt: status === BookingStatus.CANCELLED ? new Date(paidAt.getTime() + DAY_MS) : null,
      };
      await prisma.booking.upsert({ where: { id }, create: { id, ...data }, update: data });
    }
  }
}

export async function seedDemoActivity(
  prisma: PrismaClient,
  defaultCommission: string,
): Promise<void> {
  const members = await seedMembers(prisma);
  await seedFollows(prisma, members);
  await seedDailyStats(prisma);
  await seedBookings(prisma, members, defaultCommission);
}
