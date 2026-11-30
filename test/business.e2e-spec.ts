import { riyadhPeriod } from '../src/common/domain/riyadh-day';
import { E2eContext } from './e2e-context';

const MEMBER = 'e2e.coupon@wazn.test';
const COACH = 'e2e.coach@pulse.test';
const PARTNER_OWNER = 'e2e.newowner@gym.test';
const COUPON = 'E2ESAVE25';
const MALQA_1M = 'seed_branch_pulse_malqa_m1';
const HITTIN_6M = 'seed_branch_pulse_hittin_m6';

interface Plan {
  id: string;
  months: number;
  price: number;
  verifiedAt: string;
  offers: { id: string; status: string }[];
}
interface Branch {
  branchId: string;
  district: string;
  plans: Plan[];
}

describe('Portal business pages and admin dashboard (e2e)', () => {
  let ctx: E2eContext;
  let owner: string;
  let manager: string;
  let desk: string;
  let admin: string;
  let member: string;
  const invoicesBefore = new Set<string>();
  let hittinPlan: Plan;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  async function cleanup(): Promise<void> {
    await ctx.prisma.offer.deleteMany({ where: { title: { startsWith: 'E2E ' } } });
    await ctx.deleteMembers([MEMBER]);
    await ctx.prisma.coupon.deleteMany({ where: { code: COUPON } });
    await ctx.prisma.staff.deleteMany({ where: { user: { email: COACH } } });
    await ctx.prisma.user.deleteMany({ where: { email: COACH } });
    const gyms = await ctx.prisma.gym.findMany({ where: { nameEn: 'E2E Partner Gym' } });
    const gymIds = gyms.map((gym) => gym.id);
    await ctx.prisma.staff.deleteMany({ where: { gymId: { in: gymIds } } });
    await ctx.prisma.user.deleteMany({ where: { email: PARTNER_OWNER } });
    await ctx.prisma.partnerRequest.deleteMany({ where: { email: PARTNER_OWNER } });
    await ctx.prisma.branch.deleteMany({ where: { gymId: { in: gymIds } } });
    await ctx.prisma.gym.deleteMany({ where: { id: { in: gymIds } } });
  }

  beforeAll(async () => {
    ctx = await E2eContext.start();
    await cleanup();
    for (const invoice of await ctx.prisma.invoice.findMany({ select: { id: true } })) {
      invoicesBefore.add(invoice.id);
    }
    owner = await ctx.signIn('owner@pulse.test');
    manager = await ctx.signIn('hittin.manager@pulse.test');
    desk = await ctx.signIn('malqa.desk@pulse.test');
    admin = await ctx.signIn('admin@wazn.local');
    member = await ctx.signIn(MEMBER);
    await ctx
      .http()
      .patch('/v1/me')
      .set(auth(member))
      .send({ name: 'Reem', phone: '0599000077' })
      .expect(200);
  });

  afterAll(async () => {
    try {
      // Put statements back the way the seed had them.
      const created = (await ctx.prisma.invoice.findMany({ select: { id: true } }))
        .map((invoice) => invoice.id)
        .filter((id) => !invoicesBefore.has(id));
      await ctx.prisma.booking.updateMany({
        where: { invoiceId: { in: created } },
        data: { invoiceId: null },
      });
      await ctx.prisma.invoice.deleteMany({ where: { id: { in: created } } });
      await ctx.prisma.plan.update({
        where: { id: HITTIN_6M },
        data: { price: hittinPlan.price, verifiedAt: new Date(hittinPlan.verifiedAt) },
      });
      await cleanup();
    } finally {
      await ctx.stop();
    }
  });

  describe('prices & offers', () => {
    it('scopes pricing by role', async () => {
      const all = await ctx.http().get('/v1/gym/pricing').set(auth(owner)).expect(200);
      const branches = all.body as Branch[];
      expect(branches.map((branch) => branch.district).sort()).toEqual(['Al Malqa', 'Hittin']);

      const mine = await ctx.http().get('/v1/gym/pricing').set(auth(manager)).expect(200);
      expect((mine.body as Branch[]).map((branch) => branch.district)).toEqual(['Hittin']);
      const found = (mine.body as Branch[])[0]?.plans.find((plan) => plan.id === HITTIN_6M);
      if (found === undefined) throw new Error('missing Hittin 6-month plan');
      hittinPlan = found;
      expect(hittinPlan.months).toBe(6);

      await ctx.http().get('/v1/gym/pricing').set(auth(desk)).expect(403);
    });

    it('saving a price marks it verified now', async () => {
      await ctx
        .http()
        .put(`/v1/gym/plans/${HITTIN_6M}`)
        .set(auth(manager))
        .send({ price: 1299, renewalPrice: 1399, joiningFee: 150, freezeDays: 30, refundDays: 7 })
        .expect(204);
      const plan = await ctx.prisma.plan.findUniqueOrThrow({ where: { id: HITTIN_6M } });
      expect(plan.price).toBe(1299);
      expect(Date.now() - plan.verifiedAt.getTime()).toBeLessThan(60_000);

      const other = await ctx
        .http()
        .put('/v1/gym/plans/seed_branch_pulse_malqa_m6')
        .set(auth(manager))
        .send({ price: 1, renewalPrice: 1, joiningFee: 0, freezeDays: 0, refundDays: 0 })
        .expect(404);
      expect(other.body).toMatchObject({ code: 'PLAN_NOT_FOUND' });
    });

    it('offers wait for admin review; overlapping ones are refused', async () => {
      const startsAt = new Date(Date.now() - 60_000).toISOString();
      const endsAt = new Date(Date.now() + 10 * 86_400_000).toISOString();
      const bad = await ctx
        .http()
        .post('/v1/gym/offers')
        .set(auth(owner))
        .send({ planId: HITTIN_6M, title: 'E2E too high', price: 5000, startsAt, endsAt })
        .expect(422);
      expect(bad.body).toMatchObject({
        code: 'OFFER_INVALID',
        details: { reason: 'PRICE_NOT_LOWER' },
      });

      const submitted = await ctx
        .http()
        .post('/v1/gym/offers')
        .set(auth(owner))
        .send({ planId: HITTIN_6M, title: 'E2E National Day', price: 999, startsAt, endsAt })
        .expect(201);
      const offer = submitted.body as { id: string; status: string; percentOff: number };
      expect(offer).toMatchObject({ status: 'PENDING_REVIEW', percentOff: 23 });

      // Not public yet.
      const before = await ctx.prisma.offer.findUniqueOrThrow({ where: { id: offer.id } });
      expect(before.status).toBe('PENDING_REVIEW');

      await ctx.http().get('/v1/admin/offers').set(auth(owner)).expect(403);
      const queue = await ctx.http().get('/v1/admin/offers').set(auth(admin)).expect(200);
      expect((queue.body as { id: string }[]).some((row) => row.id === offer.id)).toBe(true);

      const approved = await ctx
        .http()
        .post(`/v1/admin/offers/${offer.id}/approve`)
        .set(auth(admin))
        .expect(200);
      expect(approved.body).toMatchObject({ status: 'LIVE', gymNameEn: 'Pulse Fitness' });

      const overlap = await ctx
        .http()
        .post('/v1/gym/offers')
        .set(auth(owner))
        .send({ planId: HITTIN_6M, title: 'E2E second', price: 899, startsAt, endsAt })
        .expect(422);
      expect(overlap.body).toMatchObject({ details: { reason: 'OVERLAPS_LIVE_OFFER' } });

      await ctx.http().delete(`/v1/gym/offers/${offer.id}`).set(auth(owner)).expect(204);
      const ended = await ctx.prisma.offer.findUniqueOrThrow({ where: { id: offer.id } });
      expect(ended.status).toBe('ENDED');
    });
  });

  describe('coupons → payment → check-in → payouts', () => {
    it('owner creates a coupon; a member uses it; commission is on the discounted price', async () => {
      await ctx.http().get('/v1/gym/coupons').set(auth(manager)).expect(403);
      const created = await ctx
        .http()
        .post('/v1/gym/coupons')
        .set(auth(owner))
        .send({
          code: COUPON.toLowerCase(),
          kind: 'PERCENT',
          value: 25,
          maxRedemptions: 1,
          startsAt: new Date(Date.now() - 60_000).toISOString(),
          endsAt: new Date(Date.now() + 86_400_000).toISOString(),
        })
        .expect(201);
      expect(created.body).toMatchObject({ code: COUPON, status: 'ACTIVE', redemptions: 0 });

      const dup = await ctx
        .http()
        .post('/v1/gym/coupons')
        .set(auth(owner))
        .send({
          code: COUPON,
          kind: 'AMOUNT',
          value: 50,
          startsAt: new Date().toISOString(),
          endsAt: new Date(Date.now() + 86_400_000).toISOString(),
        })
        .expect(409);
      expect(dup.body).toMatchObject({ code: 'COUPON_CODE_TAKEN' });

      const booked = await ctx
        .http()
        .post('/v1/bookings')
        .set(auth(member))
        .send({ planId: MALQA_1M })
        .expect(201);
      const booking = booked.body as { id: string; lockedPrice: number; joiningFee: number };

      const wrong = await ctx
        .http()
        .post(`/v1/bookings/${booking.id}/coupon`)
        .set(auth(member))
        .send({ code: 'NOPE123' })
        .expect(422);
      expect(wrong.body).toMatchObject({
        code: 'COUPON_INVALID',
        details: { reason: 'NOT_FOUND' },
      });

      const discount = Math.floor((booking.lockedPrice * 25) / 100);
      const applied = await ctx
        .http()
        .post(`/v1/bookings/${booking.id}/coupon`)
        .set(auth(member))
        .send({ code: 'e2esave25' })
        .expect(200);
      expect(applied.body).toMatchObject({
        couponCode: COUPON,
        discount,
        totalAmount: booking.lockedPrice - discount + booking.joiningFee,
      });

      const paid = await ctx
        .http()
        .post(`/v1/bookings/${booking.id}/pay`)
        .set(auth(member))
        .send({ method: 'MADA', cardNumber: '4111111111111111' })
        .expect(200);
      const code = (paid.body as { code: string }).code;

      await ctx.http().post(`/v1/gym/codes/${code}/confirm`).set(auth(desk)).expect(200);
      const row = await ctx.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      // Pulse uses the default 10%.
      expect(row.commission?.toFixed(2)).toBe(((booking.lockedPrice - discount) / 10).toFixed(2));

      const list = await ctx.http().get('/v1/gym/coupons').set(auth(owner)).expect(200);
      expect((list.body as { code: string }[]).find((c) => c.code === COUPON)).toMatchObject({
        redemptions: 1,
        status: 'EXHAUSTED',
        discountGiven: discount,
      });
    });

    it('shows the running statement, then a monthly statement the admin marks paid', async () => {
      await ctx.http().get('/v1/gym/payouts').set(auth(manager)).expect(403);
      const before = await ctx.http().get('/v1/gym/payouts').set(auth(owner)).expect(200);
      const current = (before.body as { current: { period: string; bookingCount: number } })
        .current;
      expect(current.period).toBe(riyadhPeriod(new Date()));
      expect(current.bookingCount).toBeGreaterThan(0);

      const run = await ctx
        .http()
        .post('/v1/admin/invoices/run')
        .set(auth(admin))
        .send({ period: current.period })
        .expect(200);
      expect((run.body as { bookings: number }).bookings).toBeGreaterThan(0);

      const after = await ctx.http().get('/v1/gym/payouts').set(auth(owner)).expect(200);
      const payouts = after.body as {
        current: { bookingCount: number };
        invoices: {
          id: string;
          period: string;
          sales: string;
          commission: string;
          payout: string;
          status: string;
        }[];
      };
      expect(payouts.current.bookingCount).toBe(0);
      const invoice = payouts.invoices.find((row) => row.period === current.period);
      expect(invoice).toBeDefined();
      if (invoice === undefined) return;
      expect(Number(invoice.sales) - Number(invoice.commission)).toBeCloseTo(
        Number(invoice.payout),
      );

      const detail = await ctx
        .http()
        .get(`/v1/gym/payouts/${invoice.id}`)
        .set(auth(owner))
        .expect(200);
      expect((detail.body as { lines: unknown[] }).lines.length).toBe(current.bookingCount);

      await ctx
        .http()
        .post(`/v1/admin/invoices/${invoice.id}/pay`)
        .set(auth(admin))
        .send({ reference: 'TRX-E2E-1' })
        .expect(204);
      const paid = await ctx
        .http()
        .get(`/v1/gym/payouts/${invoice.id}`)
        .set(auth(owner))
        .expect(200);
      expect(paid.body).toMatchObject({ status: 'PAID', paymentRef: 'TRX-E2E-1' });
    });
  });

  describe('team', () => {
    it('owner invites, changes and removes a teammate; member emails are refused', async () => {
      const taken = await ctx
        .http()
        .post('/v1/gym/staff')
        .set(auth(owner))
        .send({ email: MEMBER, name: 'Reem', role: 'FRONT_DESK' })
        .expect(409);
      expect(taken.body).toMatchObject({ code: 'EMAIL_IN_USE' });

      const invited = await ctx
        .http()
        .post('/v1/gym/staff')
        .set(auth(owner))
        .send({
          email: COACH,
          name: 'Coach Faisal',
          role: 'FRONT_DESK',
          branchId: 'seed_branch_pulse_hittin',
        })
        .expect(201);
      const staff = invited.body as { id: string; role: string; branchDistrict: string };
      expect(staff).toMatchObject({ role: 'FRONT_DESK', branchDistrict: 'Hittin' });
      expect(ctx.mailer.sent.some((mail) => mail.to === COACH)).toBe(true);

      const coach = await ctx.signIn(COACH);
      const me = await ctx.http().get('/v1/gym/me').set(auth(coach)).expect(200);
      expect(me.body).toMatchObject({ access: { role: 'FRONT_DESK' }, permissions: ['CHECK_IN'] });

      await ctx
        .http()
        .patch(`/v1/gym/staff/${staff.id}`)
        .set(auth(owner))
        .send({ role: 'BRANCH_MANAGER', branchId: 'seed_branch_pulse_hittin' })
        .expect(204);

      const list = await ctx.http().get('/v1/gym/staff').set(auth(owner)).expect(200);
      const rows = list.body as { id: string; role: string; isYou: boolean }[];
      expect(rows.find((row) => row.id === staff.id)?.role).toBe('BRANCH_MANAGER');
      const self = rows.find((row) => row.isYou);
      expect(self?.role).toBe('OWNER');

      const selfRemove = await ctx
        .http()
        .delete(`/v1/gym/staff/${self?.id ?? ''}`)
        .set(auth(owner))
        .expect(422);
      expect(selfRemove.body).toMatchObject({ details: { reason: 'SELF' } });

      await ctx.http().delete(`/v1/gym/staff/${staff.id}`).set(auth(owner)).expect(204);
      await ctx.http().get('/v1/gym/me').set(auth(coach)).expect(403);
    });
  });

  describe('admin', () => {
    it('only admins get in', async () => {
      await ctx.http().get('/v1/admin/overview').set(auth(member)).expect(403);
      const overview = await ctx.http().get('/v1/admin/overview').set(auth(admin)).expect(200);
      expect(overview.body).toMatchObject({ gyms: { partner: expect.any(Number) as number } });
      expect((overview.body as { commission: string }).commission).toMatch(/^\d+\.\d{2}$/);
    });

    it('approves a partner request into a gym the owner can run', async () => {
      const submitted = await ctx
        .http()
        .post('/v1/partner-requests')
        .send({
          gymName: 'E2E Partner Gym',
          contactName: 'Hessa',
          email: PARTNER_OWNER,
          phone: '0501234567',
          city: 'Jeddah',
          branchCount: 1,
        })
        .expect(201);
      const requestId = (submitted.body as { id: string }).id;

      const queue = await ctx
        .http()
        .get('/v1/admin/partner-requests?status=NEW')
        .set(auth(admin))
        .expect(200);
      expect((queue.body as { id: string }[]).some((row) => row.id === requestId)).toBe(true);

      const approved = await ctx
        .http()
        .post(`/v1/admin/partner-requests/${requestId}/approve`)
        .set(auth(admin))
        .send({
          nameEn: 'E2E Partner Gym',
          nameAr: 'نادي التجربة',
          ownerName: 'Hessa',
          ownerEmail: PARTNER_OWNER,
          commissionRate: '0.08',
        })
        .expect(201);
      const { gymId } = approved.body as { gymId: string };

      const again = await ctx
        .http()
        .post(`/v1/admin/partner-requests/${requestId}/approve`)
        .set(auth(admin))
        .send({ nameEn: 'Again', nameAr: 'مرة', ownerName: 'Again', ownerEmail: 'again@y.test' })
        .expect(409);
      expect(again.body).toMatchObject({ code: 'PARTNER_REQUEST_CLOSED' });

      const branch = await ctx
        .http()
        .post(`/v1/admin/gyms/${gymId}/branches`)
        .set(auth(admin))
        .send({ district: 'Al Rawdah', city: 'Jeddah', gender: 'WOMEN', lat: 21.56, lng: 39.16 })
        .expect(201);
      const { branchId } = branch.body as { branchId: string };

      const newOwner = await ctx.signIn(PARTNER_OWNER);
      await ctx
        .http()
        .post('/v1/gym/plans')
        .set(auth(newOwner))
        .send({
          branchId,
          months: 1,
          price: 250,
          renewalPrice: 250,
          joiningFee: 0,
          freezeDays: 0,
          refundDays: 0,
        })
        .expect(201);
      const pricing = await ctx.http().get('/v1/gym/pricing').set(auth(newOwner)).expect(200);
      expect((pricing.body as Branch[])[0]?.plans).toHaveLength(1);

      const gyms = await ctx.http().get('/v1/admin/gyms').set(auth(admin)).expect(200);
      expect((gyms.body as { id: string }[]).find((gym) => gym.id === gymId)).toMatchObject({
        status: 'PARTNER',
        commissionRate: '0.08',
        branchCount: 1,
        planCount: 1,
        cities: ['Jeddah'],
      });
      await ctx.prisma.plan.deleteMany({ where: { branchId } });
    });

    it('lists stale prices and clears one when verified', async () => {
      const stale = await ctx.http().get('/v1/admin/plans/stale').set(auth(admin)).expect(200);
      const rows = stale.body as { planId: string; daysOld: number }[];
      expect(rows.length).toBeGreaterThan(0);
      const first = rows[0];
      if (first === undefined) return;
      const original = await ctx.prisma.plan.findUniqueOrThrow({ where: { id: first.planId } });
      await ctx.http().post(`/v1/admin/plans/${first.planId}/verify`).set(auth(admin)).expect(204);
      const after = await ctx.http().get('/v1/admin/plans/stale').set(auth(admin)).expect(200);
      expect((after.body as { planId: string }[]).some((row) => row.planId === first.planId)).toBe(
        false,
      );
      await ctx.prisma.plan.update({
        where: { id: first.planId },
        data: { verifiedAt: original.verifiedAt },
      });
    });

    it('reads and validates settings', async () => {
      const current = await ctx.http().get('/v1/admin/settings').set(auth(admin)).expect(200);
      const bad = await ctx
        .http()
        .put('/v1/admin/settings')
        .set(auth(admin))
        .send({ defaultCommissionRate: '15%' })
        .expect(400);
      expect(bad.body).toMatchObject({ code: 'VALIDATION_FAILED' });
      const saved = await ctx
        .http()
        .put('/v1/admin/settings')
        .set(auth(admin))
        .send(current.body as object)
        .expect(200);
      expect(saved.body).toEqual(current.body);
    });

    it('lists bookings with commission', async () => {
      const response = await ctx
        .http()
        .get('/v1/admin/bookings?status=CONFIRMED')
        .set(auth(admin))
        .expect(200);
      const rows = response.body as { status: string; commission: string | null }[];
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row.status).toBe('CONFIRMED');
        expect(row.commission).toMatch(/^\d+\.\d{2}$/);
      }
    });
  });
});
