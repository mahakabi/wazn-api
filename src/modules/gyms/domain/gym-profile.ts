import { type Gender, type GymStatus } from '../../catalog/domain/catalog-types';

export type PostType = 'REEL' | 'PHOTO';

export const POST_TYPES: readonly PostType[] = ['REEL', 'PHOTO'];

export interface GymProfileBranch {
  readonly id: string;
  readonly district: string;
  readonly gender: Gender;
  /** Google Places id, when the branch is linked to its real place (photos, address). */
  readonly placeId: string | null;
  readonly address: string | null;
}

/** A gym's public page: brand, story, reach. Media URLs may be relative to the API host. */
export interface GymProfile {
  readonly id: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly status: GymStatus;
  /** #RRGGBB; the app derives the cover gradient and avatar from it when there's no image. */
  readonly brandColor: string | null;
  readonly logoUrl: string | null;
  readonly coverUrl: string | null;
  readonly bioEn: string | null;
  readonly bioAr: string | null;
  readonly instagram: string | null;
  readonly website: string | null;
  readonly followerCount: number;
  readonly postCount: number;
  readonly branches: readonly GymProfileBranch[];
}

export interface GymPost {
  readonly id: string;
  readonly gymId: string;
  readonly type: PostType;
  /** Video for a REEL, image for a PHOTO. */
  readonly mediaUrl: string;
  /** Poster image for a REEL. */
  readonly thumbnailUrl: string | null;
  readonly captionEn: string | null;
  readonly captionAr: string | null;
  readonly views: number;
  readonly publishedAt: Date;
}

export interface FollowState {
  readonly gymId: string;
  readonly following: boolean;
  readonly followerCount: number;
}

/** A licensed photo of a branch (Google Places). Show the attribution with it. */
export interface GymPhoto {
  readonly url: string;
  readonly attribution: string;
  readonly attributionUrl: string | null;
}
