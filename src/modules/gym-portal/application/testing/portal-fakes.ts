import { type GymPost } from '../../../gyms/domain/gym-profile';
import { type MediaType } from '../../domain/media-file';
import { type PortalProfile, type ProfileChanges, type TopPost } from '../../domain/portal-views';
import { type MediaStorage } from '../../domain/ports/media-storage';
import {
  type NewPost,
  type PortalProfileStore,
  type ProfileImage,
} from '../../domain/ports/portal-profile-store';
import {
  type BookingFact,
  type DailyCounter,
  type PortalBookingRecord,
  type PortalScope,
  type PortalStatsReader,
} from '../../domain/ports/portal-stats-reader';
import { type StaffAccessReader } from '../../domain/ports/staff-access-reader';
import { type StaffAccess } from '../../domain/staff-access';

export function staffAccess(
  role: StaffAccess['role'],
  branchId: string | null = null,
): StaffAccess {
  return {
    staffId: `staff-${role}`,
    role,
    gymId: 'gym1',
    gymNameEn: 'Pulse',
    gymNameAr: 'بلس',
    branchId,
    branchDistrict: branchId === null ? null : 'Al Malqa',
  };
}

export class FakeStaffAccessReader implements StaffAccessReader {
  constructor(private readonly byUser: Record<string, StaffAccess[]>) {}

  accessesOf(userId: string): Promise<StaffAccess[]> {
    return Promise.resolve(this.byUser[userId] ?? []);
  }
}

export class FakePortalStats implements PortalStatsReader {
  followers = 0;
  newFollowers = 0;
  counters: DailyCounter[] = [];
  facts: BookingFact[] = [];
  records: PortalBookingRecord[] = [];
  top: TopPost[] = [];
  readonly scopes: PortalScope[] = [];

  followerCount(): Promise<number> {
    return Promise.resolve(this.followers);
  }

  followersSince(): Promise<number> {
    return Promise.resolve(this.newFollowers);
  }

  dailyCounters(): Promise<DailyCounter[]> {
    return Promise.resolve(this.counters);
  }

  bookingFacts(scope: PortalScope): Promise<BookingFact[]> {
    this.scopes.push(scope);
    return Promise.resolve(this.facts);
  }

  topPosts(): Promise<TopPost[]> {
    return Promise.resolve(this.top);
  }

  bookings(scope: PortalScope): Promise<PortalBookingRecord[]> {
    this.scopes.push(scope);
    return Promise.resolve(this.records);
  }
}

export class InMemoryProfileStore implements PortalProfileStore {
  profileRow: PortalProfile = {
    gymId: 'gym1',
    nameEn: 'Pulse',
    nameAr: 'بلس',
    brandColor: null,
    logoUrl: null,
    coverUrl: '/media/uploads/gym1/old-cover.jpg',
    bioEn: null,
    bioAr: null,
    instagram: null,
  };
  readonly postRows: GymPost[] = [];

  profile(): Promise<PortalProfile> {
    return Promise.resolve(this.profileRow);
  }

  update(_gymId: string, changes: ProfileChanges): Promise<PortalProfile> {
    const defined = Object.fromEntries(
      Object.entries(changes).filter(([, value]) => value !== undefined),
    );
    this.profileRow = { ...this.profileRow, ...defined };
    return Promise.resolve(this.profileRow);
  }

  setImage(_gymId: string, image: ProfileImage, url: string): Promise<string | null> {
    const previous = image === 'cover' ? this.profileRow.coverUrl : this.profileRow.logoUrl;
    this.profileRow =
      image === 'cover'
        ? { ...this.profileRow, coverUrl: url }
        : { ...this.profileRow, logoUrl: url };
    return Promise.resolve(previous);
  }

  posts(): Promise<GymPost[]> {
    return Promise.resolve(this.postRows);
  }

  createPost(post: NewPost): Promise<GymPost> {
    const created: GymPost = { ...post, id: `post${this.postRows.length + 1}`, views: 0 };
    this.postRows.push(created);
    return Promise.resolve(created);
  }

  deletePost(gymId: string, postId: string): Promise<GymPost | null> {
    const index = this.postRows.findIndex((post) => post.id === postId && post.gymId === gymId);
    if (index < 0) return Promise.resolve(null);
    const [removed] = this.postRows.splice(index, 1);
    return Promise.resolve(removed ?? null);
  }
}

export class MemoryMediaStorage implements MediaStorage {
  readonly saved: { url: string; type: MediaType }[] = [];
  readonly removed: string[] = [];

  save(gymId: string, _bytes: Uint8Array, type: MediaType): Promise<string> {
    const url = `/media/uploads/${gymId}/${this.saved.length + 1}.${type.split('/')[1] ?? 'bin'}`;
    this.saved.push({ url, type });
    return Promise.resolve(url);
  }

  remove(url: string): Promise<void> {
    this.removed.push(url);
    return Promise.resolve();
  }
}

const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0));

export const JPEG = { bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]), size: 6 };
export const MP4 = { bytes: Uint8Array.from([0, 0, 0, 0x18, ...ascii('ftypmp42')]), size: 12 };
export const SCRIPT = { bytes: Uint8Array.from(ascii('<script>')), size: 8 };
