import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { type GymPost, type PostType } from '../../gyms/domain/gym-profile';
import { PortalPostNotFoundError } from '../domain/errors/portal-post-not-found.error';
import { UnsupportedMediaError } from '../domain/errors/unsupported-media.error';
import { type MediaFile } from '../domain/media-file';
import { type PortalProfile, type ProfileChanges } from '../domain/portal-views';
import { MEDIA_STORAGE, type MediaStorage } from '../domain/ports/media-storage';
import {
  PORTAL_PROFILE_STORE,
  type PortalProfileStore,
  type ProfileImage,
} from '../domain/ports/portal-profile-store';
import { acceptMedia } from './media-intake';
import { PortalAccess } from './portal-access';

@Injectable()
export class GetPortalProfileUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PROFILE_STORE) private readonly store: PortalProfileStore,
  ) {}

  async execute(userId: string): Promise<PortalProfile> {
    const access = await this.access.require(userId, 'VIEW_OVERVIEW');
    return this.store.profile(access.gymId);
  }
}

/** Bio, Instagram and brand color. Owner only: it's the whole gym's public page. */
@Injectable()
export class UpdatePortalProfileUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PROFILE_STORE) private readonly store: PortalProfileStore,
  ) {}

  async execute(userId: string, changes: ProfileChanges): Promise<PortalProfile> {
    const access = await this.access.require(userId, 'MANAGE_PROFILE');
    return this.store.update(access.gymId, normalize(changes));
  }
}

/** Empty text clears a field; Instagram is stored without @. */
function normalize(changes: ProfileChanges): ProfileChanges {
  const clean = (value: string | null | undefined): string | null | undefined =>
    value === undefined ? undefined : value === null || value.trim() === '' ? null : value.trim();
  const instagram = clean(changes.instagram);
  const brandColor = clean(changes.brandColor);
  return {
    brandColor: typeof brandColor === 'string' ? brandColor.toUpperCase() : brandColor,
    bioEn: clean(changes.bioEn),
    bioAr: clean(changes.bioAr),
    instagram: typeof instagram === 'string' ? instagram.replace(/^@+/, '') : instagram,
  };
}

/** Replaces the cover or logo; the old upload is deleted. */
@Injectable()
export class UploadProfileImageUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PROFILE_STORE) private readonly store: PortalProfileStore,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStorage,
  ) {}

  async execute(userId: string, image: ProfileImage, file: MediaFile): Promise<PortalProfile> {
    const access = await this.access.require(userId, 'MANAGE_PROFILE');
    const type = acceptMedia(file, ['IMAGE']);
    const url = await this.media.save(access.gymId, file.bytes, type);
    const previous = await this.store.setImage(access.gymId, image, url);
    if (previous !== null) await this.media.remove(previous);
    return this.store.profile(access.gymId);
  }
}

@Injectable()
export class ListPortalPostsUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PROFILE_STORE) private readonly store: PortalProfileStore,
  ) {}

  async execute(userId: string): Promise<GymPost[]> {
    const access = await this.access.require(userId, 'MANAGE_POSTS');
    return this.store.posts(access.gymId);
  }
}

export interface NewPostInput {
  readonly type: PostType;
  /** MP4 for a reel, image for a photo. */
  readonly media: MediaFile;
  /** Poster frame for a reel (the portal captures one in the browser). */
  readonly thumbnail: MediaFile | null;
  readonly captionEn: string | null;
  readonly captionAr: string | null;
}

/** Publishes a reel or photo to the gym's page right away. */
@Injectable()
export class CreatePostUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PROFILE_STORE) private readonly store: PortalProfileStore,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStorage,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, input: NewPostInput): Promise<GymPost> {
    const access = await this.access.require(userId, 'MANAGE_POSTS');
    const reel = input.type === 'REEL';
    const mediaType = acceptMedia(input.media, reel ? ['VIDEO'] : ['IMAGE']);
    if (reel && input.thumbnail === null) throw new UnsupportedMediaError();
    const thumbnailType = reel && input.thumbnail ? acceptMedia(input.thumbnail, ['IMAGE']) : null;

    const mediaUrl = await this.media.save(access.gymId, input.media.bytes, mediaType);
    const thumbnailUrl =
      input.thumbnail && thumbnailType
        ? await this.media.save(access.gymId, input.thumbnail.bytes, thumbnailType)
        : null;
    const caption = (text: string | null): string | null =>
      text === null || text.trim() === '' ? null : text.trim();
    return this.store.createPost({
      gymId: access.gymId,
      type: input.type,
      mediaUrl,
      thumbnailUrl,
      captionEn: caption(input.captionEn),
      captionAr: caption(input.captionAr),
      publishedAt: this.clock.now(),
    });
  }
}

@Injectable()
export class DeletePostUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PROFILE_STORE) private readonly store: PortalProfileStore,
    @Inject(MEDIA_STORAGE) private readonly media: MediaStorage,
  ) {}

  async execute(userId: string, postId: string): Promise<void> {
    const access = await this.access.require(userId, 'MANAGE_POSTS');
    const deleted = await this.store.deletePost(access.gymId, postId);
    if (deleted === null) throw new PortalPostNotFoundError();
    await this.media.remove(deleted.mediaUrl);
    if (deleted.thumbnailUrl !== null) await this.media.remove(deleted.thumbnailUrl);
  }
}
