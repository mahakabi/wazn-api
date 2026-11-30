import { type GymPost, type PostType } from '../../../gyms/domain/gym-profile';
import { type PortalProfile, type ProfileChanges } from '../portal-views';

export type ProfileImage = 'cover' | 'logo';

export interface NewPost {
  readonly gymId: string;
  readonly type: PostType;
  readonly mediaUrl: string;
  readonly thumbnailUrl: string | null;
  readonly captionEn: string | null;
  readonly captionAr: string | null;
  readonly publishedAt: Date;
}

export interface PortalProfileStore {
  profile(gymId: string): Promise<PortalProfile>;
  update(gymId: string, changes: ProfileChanges): Promise<PortalProfile>;
  /** Returns the image URL it replaced, so the old file can be removed. */
  setImage(gymId: string, image: ProfileImage, url: string): Promise<string | null>;
  posts(gymId: string): Promise<GymPost[]>;
  createPost(post: NewPost): Promise<GymPost>;
  /** Null when the post isn't the gym's. */
  deletePost(gymId: string, postId: string): Promise<GymPost | null>;
}

export const PORTAL_PROFILE_STORE = Symbol('PORTAL_PROFILE_STORE');
