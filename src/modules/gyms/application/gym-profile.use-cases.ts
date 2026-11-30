import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { PLACE_FINDER, type PlaceFinder } from '../../../common/domain/place-finder';
import { riyadhDay } from '../../../common/domain/riyadh-day';
import { GymNotFoundError } from '../domain/errors/gym-not-found.error';
import { PostNotFoundError } from '../domain/errors/post-not-found.error';
import {
  type FollowState,
  type GymPhoto,
  type GymPost,
  type GymProfile,
} from '../domain/gym-profile';
import {
  GYM_PROFILE_REPOSITORY,
  type GymProfileRepository,
} from '../domain/gym-profile-repository';

export const MAX_POSTS = 60;

@Injectable()
export class GetGymProfileUseCase {
  constructor(@Inject(GYM_PROFILE_REPOSITORY) private readonly gyms: GymProfileRepository) {}

  async execute(gymId: string): Promise<GymProfile> {
    const profile = await this.gyms.findProfile(gymId);
    if (profile === null) throw new GymNotFoundError(gymId);
    return profile;
  }
}

const MAX_PHOTOS = 6;

/**
 * Real photos of the gym from Google Places (licensed, shown with attribution). Empty when the
 * gym isn't linked to Google or no key is set; gyms' own uploads stay the main media.
 */
@Injectable()
export class GymPhotosUseCase {
  constructor(
    @Inject(GYM_PROFILE_REPOSITORY) private readonly gyms: GymProfileRepository,
    @Inject(PLACE_FINDER) private readonly places: PlaceFinder,
  ) {}

  async execute(gymId: string, branchId: string | null): Promise<GymPhoto[]> {
    const profile = await this.gyms.findProfile(gymId);
    if (profile === null) throw new GymNotFoundError(gymId);
    const linked = profile.branches.filter((branch) => branch.placeId !== null);
    const branch = linked.find((row) => row.id === branchId) ?? linked[0];
    if (branch?.placeId === undefined || branch.placeId === null || !this.places.enabled) {
      return [];
    }
    return this.places.photos(branch.placeId, MAX_PHOTOS);
  }
}

@Injectable()
export class ListGymPostsUseCase {
  constructor(@Inject(GYM_PROFILE_REPOSITORY) private readonly gyms: GymProfileRepository) {}

  async execute(gymId: string): Promise<GymPost[]> {
    if ((await this.gyms.findProfile(gymId)) === null) throw new GymNotFoundError(gymId);
    return this.gyms.listPosts(gymId, MAX_POSTS);
  }
}

/** Follow / unfollow a gym; both are idempotent and return the new follower count. */
@Injectable()
export class SetFollowUseCase {
  constructor(@Inject(GYM_PROFILE_REPOSITORY) private readonly gyms: GymProfileRepository) {}

  async execute(userId: string, gymId: string, following: boolean): Promise<FollowState> {
    if ((await this.gyms.findProfile(gymId)) === null) throw new GymNotFoundError(gymId);
    if (following) {
      await this.gyms.follow(userId, gymId);
    } else {
      await this.gyms.unfollow(userId, gymId);
    }
    return { gymId, following, followerCount: await this.gyms.followerCount(gymId) };
  }
}

@Injectable()
export class ListFollowingUseCase {
  constructor(@Inject(GYM_PROFILE_REPOSITORY) private readonly gyms: GymProfileRepository) {}

  execute(userId: string): Promise<GymProfile[]> {
    return this.gyms.listFollowing(userId);
  }
}

/** Counts a visit to the gym page (for the portal's analytics). */
@Injectable()
export class RecordProfileViewUseCase {
  constructor(
    @Inject(GYM_PROFILE_REPOSITORY) private readonly gyms: GymProfileRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(gymId: string): Promise<void> {
    if ((await this.gyms.findProfile(gymId)) === null) throw new GymNotFoundError(gymId);
    await this.gyms.recordProfileView(gymId, riyadhDay(this.clock.now()));
  }
}

/** Counts a reel/photo view. */
@Injectable()
export class RecordPostViewUseCase {
  constructor(
    @Inject(GYM_PROFILE_REPOSITORY) private readonly gyms: GymProfileRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(gymId: string, postId: string): Promise<void> {
    const counted = await this.gyms.recordPostView(gymId, postId, riyadhDay(this.clock.now()));
    if (!counted) throw new PostNotFoundError(postId);
  }
}
