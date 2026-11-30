import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { GymStatus, type Prisma } from '../../../generated/prisma/client';
import { type GymPost, type GymProfile } from '../domain/gym-profile';
import { type GymProfileRepository } from '../domain/gym-profile-repository';

const PUBLIC_STATUSES = [GymStatus.LISTED, GymStatus.PARTNER];

const profileInclude = {
  branches: {
    select: { id: true, district: true, gender: true, placeId: true, address: true },
    orderBy: { district: 'asc' },
  },
  _count: { select: { followers: true, posts: true } },
} satisfies Prisma.GymInclude;

type ProfileRow = Prisma.GymGetPayload<{ include: typeof profileInclude }>;

function toProfile(row: ProfileRow): GymProfile {
  return {
    id: row.id,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    status: row.status,
    brandColor: row.brandColor,
    logoUrl: row.logoUrl,
    coverUrl: row.coverUrl,
    bioEn: row.bioEn,
    bioAr: row.bioAr,
    instagram: row.instagram,
    website: row.website,
    followerCount: row._count.followers,
    postCount: row._count.posts,
    branches: row.branches,
  };
}

@Injectable()
export class PrismaGymProfileRepository implements GymProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findProfile(gymId: string): Promise<GymProfile | null> {
    const row = await this.prisma.gym.findFirst({
      where: { id: gymId, status: { in: PUBLIC_STATUSES } },
      include: profileInclude,
    });
    return row ? toProfile(row) : null;
  }

  async listPosts(gymId: string, limit: number): Promise<GymPost[]> {
    const rows = await this.prisma.gymPost.findMany({
      where: { gymId, publishedAt: { lte: new Date() } },
      orderBy: { publishedAt: 'desc' },
      take: limit,
    });
    return rows.map((row) => ({
      id: row.id,
      gymId: row.gymId,
      type: row.type,
      mediaUrl: row.mediaUrl,
      thumbnailUrl: row.thumbnailUrl,
      captionEn: row.captionEn,
      captionAr: row.captionAr,
      views: row.views,
      publishedAt: row.publishedAt,
    }));
  }

  async follow(userId: string, gymId: string): Promise<void> {
    await this.prisma.gymFollow.upsert({
      where: { userId_gymId: { userId, gymId } },
      create: { userId, gymId },
      update: {},
    });
  }

  async unfollow(userId: string, gymId: string): Promise<void> {
    await this.prisma.gymFollow.deleteMany({ where: { userId, gymId } });
  }

  followerCount(gymId: string): Promise<number> {
    return this.prisma.gymFollow.count({ where: { gymId } });
  }

  async listFollowing(userId: string): Promise<GymProfile[]> {
    const rows = await this.prisma.gymFollow.findMany({
      where: { userId, gym: { status: { in: PUBLIC_STATUSES } } },
      orderBy: { createdAt: 'desc' },
      include: { gym: { include: profileInclude } },
    });
    return rows.map((row) => toProfile(row.gym));
  }

  async recordProfileView(gymId: string, day: Date): Promise<void> {
    await this.prisma.gymDailyStat.upsert({
      where: { gymId_day: { gymId, day } },
      create: { gymId, day, profileViews: 1 },
      update: { profileViews: { increment: 1 } },
    });
  }

  async recordPostView(gymId: string, postId: string, day: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.gymPost.updateMany({
        where: { id: postId, gymId },
        data: { views: { increment: 1 } },
      });
      if (count === 0) return false;
      await tx.gymDailyStat.upsert({
        where: { gymId_day: { gymId, day } },
        create: { gymId, day, postViews: 1 },
        update: { postViews: { increment: 1 } },
      });
      return true;
    });
  }
}
