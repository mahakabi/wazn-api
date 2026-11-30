import { type GymPost, type GymProfile } from './gym-profile';

export interface GymProfileRepository {
  /** Null for unknown and DRAFT gyms (not public). */
  findProfile(gymId: string): Promise<GymProfile | null>;
  /** Newest first. */
  listPosts(gymId: string, limit: number): Promise<GymPost[]>;
  /** Idempotent. */
  follow(userId: string, gymId: string): Promise<void>;
  /** Idempotent. */
  unfollow(userId: string, gymId: string): Promise<void>;
  followerCount(gymId: string): Promise<number>;
  /** Newest follow first. */
  listFollowing(userId: string): Promise<GymProfile[]>;
  /** +1 profile view on the gym's [day] counter. */
  recordProfileView(gymId: string, day: Date): Promise<void>;
  /** +1 view on the post and on the gym's [day] counter; false if the post isn't the gym's. */
  recordPostView(gymId: string, postId: string, day: Date): Promise<boolean>;
}

export const GYM_PROFILE_REPOSITORY = Symbol('GYM_PROFILE_REPOSITORY');
