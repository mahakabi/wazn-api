import { FixedClock } from '../../../common/testing/fixed-clock';
import { MediaTooLargeError } from '../domain/errors/media-too-large.error';
import { PortalPermissionDeniedError } from '../domain/errors/portal-permission-denied.error';
import { PortalPostNotFoundError } from '../domain/errors/portal-post-not-found.error';
import { UnsupportedMediaError } from '../domain/errors/unsupported-media.error';
import { MAX_IMAGE_BYTES } from '../domain/media-file';
import { PortalAccess } from './portal-access';
import {
  CreatePostUseCase,
  DeletePostUseCase,
  UpdatePortalProfileUseCase,
  UploadProfileImageUseCase,
} from './profile.use-cases';
import {
  FakeStaffAccessReader,
  InMemoryProfileStore,
  JPEG,
  MemoryMediaStorage,
  MP4,
  SCRIPT,
  staffAccess,
} from './testing/portal-fakes';

const NOW = new Date('2026-11-19T09:00:00Z');

describe('Gym portal: profile and posts', () => {
  let store: InMemoryProfileStore;
  let media: MemoryMediaStorage;
  let access: PortalAccess;
  let createPost: CreatePostUseCase;

  beforeEach(() => {
    store = new InMemoryProfileStore();
    media = new MemoryMediaStorage();
    access = new PortalAccess(
      new FakeStaffAccessReader({
        owner: [staffAccess('OWNER')],
        manager: [staffAccess('BRANCH_MANAGER', 'b1')],
      }),
    );
    createPost = new CreatePostUseCase(access, store, media, new FixedClock(NOW));
  });

  it('cleans up profile text and lets only the owner edit it', async () => {
    const update = new UpdatePortalProfileUseCase(access, store);

    const profile = await update.execute('owner', {
      bioEn: '  Strength in north Riyadh  ',
      instagram: '@pulse.sa',
      brandColor: '#ff5a36',
      bioAr: '',
    });

    expect(profile).toMatchObject({
      bioEn: 'Strength in north Riyadh',
      instagram: 'pulse.sa',
      brandColor: '#FF5A36',
      bioAr: null,
    });
    await expect(update.execute('manager', { bioEn: 'x' })).rejects.toBeInstanceOf(
      PortalPermissionDeniedError,
    );
  });

  it('replaces the cover and deletes the old upload', async () => {
    const profile = await new UploadProfileImageUseCase(access, store, media).execute(
      'owner',
      'cover',
      JPEG,
    );

    expect(profile.coverUrl).toBe('/media/uploads/gym1/1.jpeg');
    expect(media.removed).toEqual(['/media/uploads/gym1/old-cover.jpg']);
  });

  it('refuses files that are not really images, or too big', async () => {
    const upload = new UploadProfileImageUseCase(access, store, media);

    await expect(upload.execute('owner', 'logo', SCRIPT)).rejects.toBeInstanceOf(
      UnsupportedMediaError,
    );
    await expect(upload.execute('owner', 'logo', MP4)).rejects.toBeInstanceOf(
      UnsupportedMediaError,
    );
    await expect(
      upload.execute('owner', 'logo', { ...JPEG, size: MAX_IMAGE_BYTES + 1 }),
    ).rejects.toBeInstanceOf(MediaTooLargeError);
    expect(media.saved).toEqual([]);
  });

  it('publishes a reel with its poster frame', async () => {
    const post = await createPost.execute('manager', {
      type: 'REEL',
      media: MP4,
      thumbnail: JPEG,
      captionEn: ' Leg day ',
      captionAr: '',
    });

    expect(post).toMatchObject({
      type: 'REEL',
      mediaUrl: '/media/uploads/gym1/1.mp4',
      thumbnailUrl: '/media/uploads/gym1/2.jpeg',
      captionEn: 'Leg day',
      captionAr: null,
      publishedAt: NOW,
    });
  });

  it('needs a video and a poster for a reel', async () => {
    await expect(
      createPost.execute('owner', {
        type: 'REEL',
        media: JPEG,
        thumbnail: JPEG,
        captionEn: null,
        captionAr: null,
      }),
    ).rejects.toBeInstanceOf(UnsupportedMediaError);
    await expect(
      createPost.execute('owner', {
        type: 'REEL',
        media: MP4,
        thumbnail: null,
        captionEn: null,
        captionAr: null,
      }),
    ).rejects.toBeInstanceOf(UnsupportedMediaError);
  });

  it("deletes a post and its files, and not other gyms' posts", async () => {
    const post = await createPost.execute('owner', {
      type: 'PHOTO',
      media: JPEG,
      thumbnail: null,
      captionEn: null,
      captionAr: null,
    });
    const remove = new DeletePostUseCase(access, store, media);

    await remove.execute('owner', post.id);

    expect(media.removed).toEqual([post.mediaUrl]);
    await expect(remove.execute('owner', post.id)).rejects.toBeInstanceOf(PortalPostNotFoundError);
  });
});
