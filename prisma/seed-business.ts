import { type PrismaClient, Prisma } from '../src/generated/prisma/client';
import { riyadhMonthRange, riyadhPeriod } from '../src/common/domain/riyadh-day';
import { payoutDueAt, statementTotals } from '../src/modules/payouts/domain/statement';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysFromNow = (days: number): Date => new Date(Date.now() + days * DAY_MS);

/** Gym coupons the portal shows (one active, one used up, one paused). */
async function seedCoupons(prisma: PrismaClient): Promise<void> {
  const coupons = [
    {
      id: 'seed_coupon_pulse_welcome',
      gymId: 'seed_gym_pulse',
      code: 'WELCOME10',
      kind: 'PERCENT' as const,
      value: 10,
      maxRedemptions: null,
      redemptions: 0,
      start: -10,
      end: 50,
      active: true,
    },
    {
      id: 'seed_coupon_pulse_friday',
      gymId: 'seed_gym_pulse',
      code: 'FRIDAY50',
      kind: 'AMOUNT' as const,
      value: 50,
      maxRedemptions: 20,
      redemptions: 0,
      start: -30,
      end: -2,
      active: true,
    },
    {
      id: 'seed_coupon_lumina_ladies',
      gymId: 'seed_gym_lumina',
      code: 'LADIES15',
      kind: 'PERCENT' as const,
      value: 15,
      maxRedemptions: 100,
      redemptions: 0,
      start: -5,
      end: 25,
      active: false,
    },
    {
      id: 'seed_coupon_tide_jeddah',
      gymId: 'seed_gym_tide',
      code: 'JEDDAH20',
      kind: 'PERCENT' as const,
      value: 20,
      maxRedemptions: 50,
      redemptions: 0,
      start: -2,
      end: 40,
      active: true,
    },
  ];
  for (const { id, start, end, ...coupon } of coupons) {
    const data = { ...coupon, startsAt: daysFromNow(start), endsAt: daysFromNow(end) };
    await prisma.coupon.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
}

/** A few offers waiting for admin review. */
async function seedPendingOffers(prisma: PrismaClient): Promise<void> {
  const offers = [
    {
      id: 'seed_offer_pending_flow',
      planId: 'seed_branch_flow_malqa_m3',
      title: 'Weekend flash offer',
      percent: 0.8,
      source: 'instagram',
    },
    {
      id: 'seed_offer_pending_summit',
      planId: 'seed_branch_summit_sahafa_m12',
      title: 'Annual — founders price',
      percent: 0.75,
      source: 'portal',
    },
  ];
  for (const offer of offers) {
    const plan = await prisma.plan.findUnique({ where: { id: offer.planId } });
    if (plan === null) continue;
    const data = {
      planId: plan.id,
      title: offer.title,
      price: Math.round(plan.price * offer.percent),
      wasPrice: plan.price,
      startsAt: daysFromNow(1),
      endsAt: daysFromNow(21),
      status: 'PENDING_REVIEW' as const,
      source: offer.source,
    };
    await prisma.offer.upsert({
      where: { id: offer.id },
      create: { id: offer.id, ...data },
      update: data,
    });
  }
}

async function seedPartnerRequests(prisma: PrismaClient): Promise<void> {
  const requests = [
    {
      id: 'seed_partner_req_1',
      gymName: 'Oasis Fitness',
      contactName: 'Abdullah Al-Harbi',
      email: 'abdullah@oasisfit.sa',
      phone: '+966551234567',
      city: 'Madinah',
      branchCount: 2,
      message: 'Two branches, men only. Interested in listing our annual plans.',
      status: 'NEW' as const,
      daysAgo: 1,
    },
    {
      id: 'seed_partner_req_2',
      gymName: 'Pearl Ladies Gym',
      contactName: 'Mashael Al-Qahtani',
      email: 'mashael@pearlgym.sa',
      phone: '+966559876543',
      city: 'Jeddah',
      branchCount: 1,
      message: null,
      status: 'NEW' as const,
      daysAgo: 3,
    },
    {
      id: 'seed_partner_req_3',
      gymName: 'Peak Performance',
      contactName: 'Turki Al-Shammari',
      email: 'turki@peakperf.sa',
      phone: '+966503334455',
      city: 'Al Khobar',
      branchCount: 4,
      message: 'We already sell on our website — want to compare commission.',
      status: 'CONTACTED' as const,
      daysAgo: 9,
    },
  ];
  for (const { id, daysAgo, ...request } of requests) {
    const data = { ...request, createdAt: daysFromNow(-daysAgo) };
    await prisma.partnerRequest.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
}

async function seedReports(prisma: PrismaClient): Promise<void> {
  const reports = [
    {
      id: 'seed_report_1',
      type: 'PRICE_MISMATCH' as const,
      branchId: 'seed_branch_pulse_hittin',
      email: 'demo03@member.test',
      details: 'The desk asked for 320 SAR for one month, the app says 279.',
      daysAgo: 2,
    },
    {
      id: 'seed_report_2',
      type: 'OUTDATED_PRICE' as const,
      branchId: 'seed_branch_ironyard_yasmin',
      email: 'demo07@member.test',
      details: 'Their Instagram shows a new 3-month price.',
      daysAgo: 5,
    },
  ];
  for (const { id, email, daysAgo, ...report } of reports) {
    const user = await prisma.user.findUnique({ where: { email } });
    const branch = await prisma.branch.findUnique({ where: { id: report.branchId } });
    if (branch === null) continue;
    const data = { ...report, userId: user?.id ?? null, createdAt: daysFromNow(-daysAgo) };
    await prisma.report.upsert({ where: { id }, create: { id, ...data }, update: data });
  }
}

/**
 * Last month's check-ins go on PAID statements, so the payouts page has history. This
 * month's stay unbilled (the running statement).
 */
async function seedStatements(prisma: PrismaClient): Promise<void> {
  const period = riyadhPeriod(daysFromNow(-31));
  if (period === riyadhPeriod(new Date())) return;
  const { start, end } = riyadhMonthRange(period);
  const rows = await prisma.booking.findMany({
    where: { status: 'CONFIRMED', confirmedAt: { gte: start, lt: end } },
    select: {
      id: true,
      lockedPrice: true,
      discount: true,
      joiningFee: true,
      commission: true,
      plan: { select: { branch: { select: { gymId: true } } } },
    },
  });
  const byGym = new Map<string, typeof rows>();
  for (const row of rows) {
    const gymId = row.plan.branch.gymId;
    byGym.set(gymId, [...(byGym.get(gymId) ?? []), row]);
  }
  for (const [gymId, lines] of byGym) {
    const totals = statementTotals(
      lines.map((row) => ({
        paid: row.lockedPrice - row.discount + row.joiningFee,
        commission: row.commission?.toFixed(2) ?? '0.00',
      })),
    );
    const dueAt = payoutDueAt(period);
    const paid = dueAt.getTime() < Date.now();
    const data = {
      bookingCount: totals.bookingCount,
      sales: new Prisma.Decimal(totals.sales),
      commission: new Prisma.Decimal(totals.commission),
      total: new Prisma.Decimal(totals.payout),
      dueAt,
      status: paid ? ('PAID' as const) : ('DUE' as const),
      paidAt: paid ? dueAt : null,
      paymentRef: paid
        ? `TRX-${period.replace('-', '')}-${gymId.replace('seed_gym_', '').toUpperCase()}`
        : null,
    };
    const invoice = await prisma.invoice.upsert({
      where: { gymId_period: { gymId, period } },
      create: { gymId, period, ...data },
      update: data,
    });
    await prisma.booking.updateMany({
      where: { id: { in: lines.map((row) => row.id) } },
      data: { invoiceId: invoice.id },
    });
  }
}

export async function seedBusiness(prisma: PrismaClient): Promise<void> {
  await seedCoupons(prisma);
  await seedPendingOffers(prisma);
  await seedPartnerRequests(prisma);
  await seedReports(prisma);
  await seedStatements(prisma);
}
