import { type GymPost, type GymProfile } from '../../domain/gym-profile';
import { type GymProfileRepository } from '../../domain/gym-profile-repository';

export class InMemoryGymProfileRepository implements GymProfileRepository {
  readonly follows: { userId: string; gymId: string }[] = [];
  readonly profileViews = new Map<string, number>();
  readonly postViews = new Map<string, number>();

  constructor(
    readonly profiles: GymProfile[],
    readonly posts: GymPost[] = [],
  ) {}

  findProfile(gymId: string): Promise<GymProfile | null> {
    const profile = this.profiles.find((candidate) => candidate.id === gymId);
    if (profile === undefined || profile.status === 'DRAFT') return Promise.resolve(null);
    return Promise.resolve({
      ...profile,
      followerCount: this.count(gymId),
      postCount: this.posts.filter((post) => post.gymId === gymId).length,
    });
  }

  listPosts(gymId: string, limit: number): Promise<GymPost[]> {
    return Promise.resolve(
      this.posts
        .filter((post) => post.gymId === gymId)
        .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
        .slice(0, limit),
    );
  }

  follow(userId: string, gymId: string): Promise<void> {
    if (!this.follows.some((row) => row.userId === userId && row.gymId === gymId)) {
      this.follows.unshift({ userId, gymId });
    }
    return Promise.resolve();
  }

  unfollow(userId: string, gymId: string): Promise<void> {
    const index = this.follows.findIndex((row) => row.userId === userId && row.gymId === gymId);
    if (index >= 0) this.follows.splice(index, 1);
    return Promise.resolve();
  }

  followerCount(gymId: string): Promise<number> {
    return Promise.resolve(this.count(gymId));
  }

  async listFollowing(userId: string): Promise<GymProfile[]> {
    const result: GymProfile[] = [];
    for (const row of this.follows.filter((follow) => follow.userId === userId)) {
      const profile = await this.findProfile(row.gymId);
      if (profile !== null) result.push(profile);
    }
    return result;
  }

  recordProfileView(gymId: string, day: Date): Promise<void> {
    const key = `${gymId}:${day.toISOString()}`;
    this.profileViews.set(key, (this.profileViews.get(key) ?? 0) + 1);
    return Promise.resolve();
  }

  recordPostView(gymId: string, postId: string, day: Date): Promise<boolean> {
    if (!this.posts.some((post) => post.id === postId && post.gymId === gymId)) {
      return Promise.resolve(false);
    }
    const key = `${gymId}:${day.toISOString()}`;
    this.postViews.set(key, (this.postViews.get(key) ?? 0) + 1);
    return Promise.resolve(true);
  }

  private count(gymId: string): number {
    return this.follows.filter((row) => row.gymId === gymId).length;
  }
}
