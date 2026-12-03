import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { E2eContext } from './e2e-context';

// Plain test media (a solid-colour photo and a one-second video), not real gym content.
const FIXTURES = join(process.cwd(), 'test', 'fixtures');
const JPEG = readFileSync(join(FIXTURES, 'sample.jpg'));
const MP4 = readFileSync(join(FIXTURES, 'sample.mp4'));

interface Post {
  id: string;
  type: string;
  mediaUrl: string;
  thumbnailUrl: string | null;
}

describe('Gym portal (e2e): overview, bookings, profile, posts', () => {
  let ctx: E2eContext;
  let owner: string;
  let manager: string;
  let desk: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    ctx = await E2eContext.start();
    owner = await ctx.signIn('owner@pulse.test');
    manager = await ctx.signIn('hittin.manager@pulse.test');
    desk = await ctx.signIn('malqa.desk@pulse.test');
  });

  afterAll(async () => {
    await ctx.stop();
  });

  it('tells each role what it can do', async () => {
    const me = await ctx.http().get('/v1/gym/me').set(auth(desk)).expect(200);
    expect(me.body).toMatchObject({
      access: { role: 'FRONT_DESK', gymId: 'seed_gym_pulse', branchDistrict: 'Al Malqa' },
      permissions: ['CHECK_IN'],
    });

    const overview = await ctx.http().get('/v1/gym/overview').set(auth(desk)).expect(403);
    expect(overview.body).toMatchObject({ code: 'PORTAL_PERMISSION_DENIED' });
  });

  it('shows the owner 30 days of reach, bookings and money', async () => {
    const response = await ctx.http().get('/v1/gym/overview').set(auth(owner)).expect(200);
    const overview = response.body as {
      periodDays: number;
      followers: number;
      profileViews: number;
      daily: unknown[];
      topPosts: unknown[];
      commission: string;
    };
    expect(overview.periodDays).toBe(30);
    expect(overview.daily).toHaveLength(30);
    expect(overview.topPosts.length).toBeGreaterThan(0);
    expect(overview.commission).toMatch(/^\d+\.\d{2}$/);
  });

  it("lists bookings with masked phones, only the manager's branch for a manager", async () => {
    const all = await ctx.http().get('/v1/gym/bookings').set(auth(owner)).expect(200);
    const rows = all.body as { memberMaskedPhone: string | null; branchDistrict: string }[];
    for (const row of rows) {
      if (row.memberMaskedPhone !== null) expect(row.memberMaskedPhone).toMatch(/^05XX XXX \d{3}$/);
    }

    const branch = await ctx.http().get('/v1/gym/bookings').set(auth(manager)).expect(200);
    for (const row of branch.body as { branchDistrict: string }[]) {
      expect(row.branchDistrict).toBe('Hittin');
    }
  });

  it('lets the owner edit the profile and upload a cover', async () => {
    const patched = await ctx
      .http()
      .patch('/v1/gym/profile')
      .set(auth(owner))
      .send({ instagram: '@pulsefitness.sa', brandColor: '#ff5a36' })
      .expect(200);
    expect(patched.body).toMatchObject({ instagram: 'pulsefitness.sa', brandColor: '#FF5A36' });

    const cover = await ctx
      .http()
      .post('/v1/gym/profile/cover')
      .set(auth(owner))
      .attach('file', JPEG, 'cover.jpg')
      .expect(200);
    const coverUrl = (cover.body as { coverUrl: string }).coverUrl;
    expect(coverUrl).toMatch(/^\/media\/uploads\/seed_gym_pulse\/.+\.jpg$/);

    const bad = await ctx
      .http()
      .post('/v1/gym/profile/logo')
      .set(auth(owner))
      .attach('file', Buffer.from('<script>alert(1)</script>'), 'logo.jpg')
      .expect(400);
    expect(bad.body).toMatchObject({ code: 'UNSUPPORTED_MEDIA' });

    const forbidden = await ctx
      .http()
      .patch('/v1/gym/profile')
      .set(auth(manager))
      .send({ bioEn: 'x' })
      .expect(403);
    expect(forbidden.body).toMatchObject({ code: 'PORTAL_PERMISSION_DENIED' });

    // Put the seed cover back.
    await ctx.prisma.gym.update({
      where: { id: 'seed_gym_pulse' },
      data: { coverUrl: '/media/covers/pulse.jpg' },
    });
  });

  it('publishes a reel to the public page, then deletes it', async () => {
    const created = await ctx
      .http()
      .post('/v1/gym/posts')
      .set(auth(manager))
      .field('type', 'REEL')
      .field('captionEn', 'E2E reel')
      .attach('media', MP4, 'reel.mp4')
      .attach('thumbnail', JPEG, 'poster.jpg')
      .expect(201);
    const post = created.body as Post;
    expect(post).toMatchObject({ type: 'REEL' });
    expect(post.mediaUrl).toMatch(/\.mp4$/);
    expect(post.thumbnailUrl).toMatch(/\.jpg$/);

    const page = await ctx.http().get('/v1/gyms/seed_gym_pulse/posts').expect(200);
    expect((page.body as Post[])[0]?.id).toBe(post.id);

    await ctx.http().post(`/v1/gyms/seed_gym_pulse/posts/${post.id}/views`).expect(204);
    await ctx.http().delete(`/v1/gym/posts/${post.id}`).set(auth(manager)).expect(204);
    await ctx.http().delete(`/v1/gym/posts/${post.id}`).set(auth(manager)).expect(404);
  });

  it('accepts a partner request from the website', async () => {
    const created = await ctx
      .http()
      .post('/v1/partner-requests')
      .send({
        gymName: 'E2E Gym',
        contactName: 'Test Owner',
        email: 'e2e.partner@gym.test',
        phone: '0501234567',
        city: 'Riyadh',
        branchCount: 2,
      })
      .expect(201);
    const { id } = created.body as { id: string };
    await ctx.prisma.partnerRequest.delete({ where: { id } });
  });
});
