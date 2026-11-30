import { FixedClock } from '../../../common/testing/fixed-clock';
import { GymNotFoundError } from '../domain/errors/gym-not-found.error';
import { PostNotFoundError } from '../domain/errors/post-not-found.error';
import { type GymProfile } from '../domain/gym-profile';
import {
  GetGymProfileUseCase,
  ListFollowingUseCase,
  ListGymPostsUseCase,
  RecordPostViewUseCase,
  RecordProfileViewUseCase,
  SetFollowUseCase,
} from './gym-profile.use-cases';
import { InMemoryGymProfileRepository } from './testing/in-memory-gym-profile.repository';

function profile(id: string, status: GymProfile['status'] = 'PARTNER'): GymProfile {
  return {
    id,
    nameEn: id,
    nameAr: id,
    status,
    brandColor: '#3DF2B0',
    logoUrl: null,
    coverUrl: null,
    bioEn: null,
    bioAr: null,
    instagram: null,
    website: null,
    followerCount: 0,
    postCount: 0,
    branches: [],
  };
}

describe('Gym profiles', () => {
  let gyms: InMemoryGymProfileRepository;

  beforeEach(() => {
    gyms = new InMemoryGymProfileRepository(
      [profile('pulse'), profile('draft', 'DRAFT')],
      [
        {
          id: 'p1',
          gymId: 'pulse',
          type: 'PHOTO',
          mediaUrl: '/media/a.jpg',
          thumbnailUrl: null,
          captionEn: 'Old',
          captionAr: null,
          views: 3,
          publishedAt: new Date('2026-11-01'),
        },
        {
          id: 'p2',
          gymId: 'pulse',
          type: 'REEL',
          mediaUrl: '/media/b.mp4',
          thumbnailUrl: '/media/b.jpg',
          captionEn: 'New',
          captionAr: null,
          views: 10,
          publishedAt: new Date('2026-11-10'),
        },
      ],
    );
  });

  it('counts followers and posts on the profile', async () => {
    await new SetFollowUseCase(gyms).execute('u1', 'pulse', true);

    await expect(new GetGymProfileUseCase(gyms).execute('pulse')).resolves.toMatchObject({
      followerCount: 1,
      postCount: 2,
    });
  });

  it('lists posts newest first', async () => {
    const posts = await new ListGymPostsUseCase(gyms).execute('pulse');

    expect(posts.map((post) => post.id)).toEqual(['p2', 'p1']);
  });

  it('follows and unfollows idempotently', async () => {
    const follow = new SetFollowUseCase(gyms);

    await follow.execute('u1', 'pulse', true);
    await expect(follow.execute('u1', 'pulse', true)).resolves.toEqual({
      gymId: 'pulse',
      following: true,
      followerCount: 1,
    });
    await expect(new ListFollowingUseCase(gyms).execute('u1')).resolves.toHaveLength(1);

    await follow.execute('u1', 'pulse', false);
    await expect(follow.execute('u1', 'pulse', false)).resolves.toMatchObject({
      following: false,
      followerCount: 0,
    });
  });

  it('hides draft and unknown gyms', async () => {
    await expect(new GetGymProfileUseCase(gyms).execute('draft')).rejects.toBeInstanceOf(
      GymNotFoundError,
    );
    await expect(new SetFollowUseCase(gyms).execute('u1', 'nope', true)).rejects.toBeInstanceOf(
      GymNotFoundError,
    );
  });

  it('counts views on the Riyadh day', async () => {
    const clock = new FixedClock(new Date('2026-11-18T22:00:00Z'));

    await new RecordProfileViewUseCase(gyms, clock).execute('pulse');
    await new RecordPostViewUseCase(gyms, clock).execute('pulse', 'p2');

    expect(gyms.profileViews.get('pulse:2026-11-19T00:00:00.000Z')).toBe(1);
    expect(gyms.postViews.get('pulse:2026-11-19T00:00:00.000Z')).toBe(1);
    await expect(
      new RecordPostViewUseCase(gyms, clock).execute('lumina', 'p2'),
    ).rejects.toBeInstanceOf(PostNotFoundError);
  });
});
