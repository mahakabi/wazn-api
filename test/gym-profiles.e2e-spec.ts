import { E2eContext } from './e2e-context';

const MEMBER = 'e2e.follower@wazn.test';
const PULSE = 'seed_gym_pulse';

interface Profile {
  id: string;
  followerCount: number;
  postCount: number;
  coverUrl: string | null;
}

describe('Gym profiles (e2e): profile, posts, follow', () => {
  let ctx: E2eContext;
  let member: string;

  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    ctx = await E2eContext.start();
    await ctx.deleteMembers([MEMBER]);
    member = await ctx.signIn(MEMBER);
  });

  afterAll(async () => {
    try {
      await ctx.deleteMembers([MEMBER]);
    } finally {
      await ctx.stop();
    }
  });

  it('shows a public profile with brand, cover and posts', async () => {
    const profile = await ctx.http().get(`/v1/gyms/${PULSE}`).expect(200);
    expect(profile.body).toMatchObject({
      id: PULSE,
      nameEn: 'Pulse Fitness',
      brandColor: '#FF5A36',
      coverUrl: '/media/covers/pulse.jpg',
      postCount: 6,
    });

    const posts = await ctx.http().get(`/v1/gyms/${PULSE}/posts`).expect(200);
    const list = posts.body as { type: string; mediaUrl: string; publishedAt: string }[];
    expect(list).toHaveLength(6);
    expect(list[0]).toMatchObject({ type: 'REEL', mediaUrl: '/media/posts/pulse-legday.mp4' });
    const dates = list.map((post) => post.publishedAt);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it('lets a member follow and unfollow, and counts followers', async () => {
    const before = (await ctx.http().get(`/v1/gyms/${PULSE}`).expect(200)).body as Profile;

    const followed = await ctx
      .http()
      .put(`/v1/me/following/${PULSE}`)
      .set(auth(member))
      .expect(200);
    expect(followed.body).toEqual({
      gymId: PULSE,
      following: true,
      followerCount: before.followerCount + 1,
    });
    await ctx.http().put(`/v1/me/following/${PULSE}`).set(auth(member)).expect(200);

    const mine = await ctx.http().get('/v1/me/following').set(auth(member)).expect(200);
    expect((mine.body as Profile[]).map((gym) => gym.id)).toEqual([PULSE]);

    const unfollowed = await ctx
      .http()
      .delete(`/v1/me/following/${PULSE}`)
      .set(auth(member))
      .expect(200);
    expect(unfollowed.body).toMatchObject({
      following: false,
      followerCount: before.followerCount,
    });
  });

  it('needs an account to follow, and 404s unknown gyms', async () => {
    await ctx.http().put(`/v1/me/following/${PULSE}`).expect(401);
    const missing = await ctx.http().get('/v1/gyms/nope').expect(404);
    expect(missing.body).toMatchObject({ code: 'GYM_NOT_FOUND' });
  });
});
