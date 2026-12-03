import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { SETTING_DEFAULTS } from '../src/modules/settings/domain/setting-defaults';
import { SettingKey } from '../src/modules/settings/domain/setting-key';
import { PostType, PrismaClient, Role } from '../src/generated/prisma/client';
import { SEED_GYMS, SEED_USERS, type SeedBranch, type SeedUser } from './seed-data';
import { seedBusiness } from './seed-business';
import { seedDemoActivity } from './seed-demo';
import { seedReal } from './seed-real';
import { SEED_PROFILES } from './seed-social';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY_MS);

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function seedSettings(): Promise<void> {
  for (const [key, value] of Object.entries(SETTING_DEFAULTS)) {
    // Keep admin-edited values: only create missing keys.
    await prisma.setting.upsert({ where: { key }, create: { key, value }, update: {} });
  }
}

async function seedBranch(gymId: string, branch: SeedBranch): Promise<void> {
  const data = {
    gymId,
    district: branch.district,
    city: branch.city ?? 'Riyadh',
    gender: branch.gender,
    lat: branch.lat,
    lng: branch.lng,
    photos: [],
  };
  await prisma.branch.upsert({
    where: { id: branch.id },
    create: { id: branch.id, ...data },
    update: data,
  });

  for (const plan of branch.plans) {
    const planId = `${branch.id}_m${plan.months}`;
    const planData = {
      branchId: branch.id,
      months: plan.months,
      price: plan.price,
      renewalPrice: plan.renewalPrice,
      joiningFee: plan.joiningFee,
      freezeDays: plan.freezeDays,
      refundDays: plan.refundDays,
      verifiedAt: daysFromNow(-plan.verifiedDaysAgo),
    };
    await prisma.plan.upsert({
      where: { id: planId },
      create: { id: planId, ...planData },
      update: planData,
    });
  }

  for (const offer of branch.offers) {
    const planId = `${branch.id}_m${offer.months}`;
    const plan = branch.plans.find((candidate) => candidate.months === offer.months);
    if (!plan) throw new Error(`Seed offer on ${planId} has no matching plan`);
    const offerId = `${planId}_offer`;
    const offerData = {
      planId,
      title: offer.title,
      price: offer.price,
      wasPrice: plan.price,
      startsAt: daysFromNow(offer.startsInDays),
      endsAt: daysFromNow(offer.endsInDays),
      status: offer.status,
      source: offer.source,
      confidence: offer.confidence ?? null,
    };
    await prisma.offer.upsert({
      where: { id: offerId },
      create: { id: offerId, ...offerData },
      update: offerData,
    });
  }
}

async function seedGyms(): Promise<void> {
  for (const gym of SEED_GYMS) {
    const data = {
      nameEn: gym.nameEn,
      nameAr: gym.nameAr,
      status: gym.status,
      commissionRate: gym.commissionRate ?? null,
    };
    await prisma.gym.upsert({
      where: { id: gym.id },
      create: { id: gym.id, ...data },
      update: data,
    });
    for (const branch of gym.branches) {
      await seedBranch(gym.id, branch);
    }
  }
}

async function seedUser(user: SeedUser): Promise<void> {
  const data = { email: user.email, phone: user.phone, name: user.name, role: Role[user.role] };
  await prisma.user.upsert({
    where: { id: user.id },
    create: { id: user.id, ...data },
    update: data,
  });
  if (!user.staff) return;
  const staffData = {
    userId: user.id,
    gymId: user.staff.gymId,
    role: user.staff.role,
    branchId: user.staff.branchId ?? null,
  };
  await prisma.staff.upsert({
    where: { userId_gymId: { userId: user.id, gymId: user.staff.gymId } },
    create: staffData,
    update: staffData,
  });
}

/**
 * SEED_INBOX (e.g. someone@gmail.com) gives the demo gym's staff, a member and the admin real
 * sign-in addresses as plus-aliases of one inbox (someone+owner@gmail.com, …), so each role can
 * receive its code on the shared site. Without it the fixtures keep their .test addresses.
 */
function inboxAlias(tag: string): string | null {
  const inbox = process.env.SEED_INBOX?.trim().toLowerCase();
  if (!inbox?.includes('@')) return null;
  const [local, domain] = inbox.split('@');
  return `${local}+${tag}@${domain}`;
}

const INBOX_TAGS: Readonly<Record<string, string>> = {
  seed_user_pulse_owner: 'owner',
  seed_user_pulse_manager: 'manager',
  seed_user_pulse_desk: 'desk',
};

async function seedUsers(): Promise<void> {
  await seedUser({
    id: 'seed_user_admin',
    email: (process.env.SEED_ADMIN_EMAIL ?? inboxAlias('admin') ?? 'admin@wazn.local')
      .trim()
      .toLowerCase(),
    phone: '+966500000001',
    name: 'Admin',
    role: 'ADMIN',
  });
  // SEED_ADMIN_EMAILS (comma-separated): more admins, who sign in with codes sent to their own
  // inboxes. An address that already has an account is promoted.
  const admins = (process.env.SEED_ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.includes('@'));
  for (const email of admins) {
    await prisma.user.upsert({
      where: { email },
      create: { email, name: email.split('@')[0], role: Role.ADMIN },
      update: { role: Role.ADMIN },
    });
  }
  for (const user of SEED_USERS) {
    const tag = INBOX_TAGS[user.id];
    const alias = tag === undefined ? null : inboxAlias(tag);
    await seedUser(alias === null ? user : { ...user, email: alias });
  }
  const member = inboxAlias('member');
  if (member !== null) {
    await seedUser({
      id: 'seed_user_inbox_member',
      email: member,
      phone: '+966500000090',
      name: 'Demo Member',
      role: 'MEMBER',
    });
  }
}

async function seedProfiles(): Promise<void> {
  const now = Date.now();
  for (const profile of SEED_PROFILES) {
    await prisma.gym.update({
      where: { id: profile.gymId },
      data: {
        brandColor: profile.brandColor,
        instagram: profile.instagram,
        bioEn: profile.bioEn,
        bioAr: profile.bioAr,
        coverUrl: `/media/covers/${profile.slug}.jpg`,
      },
    });
    for (const post of profile.posts) {
      const id = `seed_post_${profile.slug}_${post.slug}`;
      const base = `/media/posts/${profile.slug}-${post.slug}`;
      const data = {
        gymId: profile.gymId,
        type: post.type,
        mediaUrl: post.type === PostType.REEL ? `${base}.mp4` : `${base}.jpg`,
        thumbnailUrl: post.type === PostType.REEL ? `${base}.jpg` : null,
        captionEn: post.captionEn,
        captionAr: post.captionAr,
        views: post.views,
        publishedAt: new Date(now - post.daysAgo * DAY_MS),
      };
      await prisma.gymPost.upsert({ where: { id }, create: { id, ...data }, update: data });
    }
  }
}

async function main(): Promise<void> {
  await seedSettings();
  await seedGyms();
  await seedProfiles();
  await seedUsers();
  const commission = await prisma.setting.findUnique({
    where: { key: SettingKey.DefaultCommission },
  });
  await seedDemoActivity(
    prisma,
    commission?.value ?? SETTING_DEFAULTS[SettingKey.DefaultCommission],
  );
  await seedBusiness(prisma);
  // fixtures: the full test dataset (e2e tests need it). real: the shared site (default).
  const dataset = (process.env.SEED_DATASET ?? 'real').trim().toLowerCase();
  if (dataset !== 'fixtures') await seedReal(prisma);
  const [gyms, branches, plans, offers] = await Promise.all([
    prisma.gym.count(),
    prisma.branch.count(),
    prisma.plan.count(),
    prisma.offer.count(),
  ]);
  console.log(`Seeded: ${gyms} gyms, ${branches} branches, ${plans} plans, ${offers} offers`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
