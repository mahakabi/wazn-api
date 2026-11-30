import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/prisma/prisma.service';
import { type Prisma } from '../../../generated/prisma/client';
import { type GymPost } from '../../gyms/domain/gym-profile';
import { type PortalProfile, type ProfileChanges } from '../domain/portal-views';
import {
  type NewPost,
  type PortalProfileStore,
  type ProfileImage,
} from '../domain/ports/portal-profile-store';

const profileSelect = {
  id: true,
  nameEn: true,
  nameAr: true,
  brandColor: true,
  logoUrl: true,
  coverUrl: true,
  bioEn: true,
  bioAr: true,
  instagram: true,
} satisfies Prisma.GymSelect;

const postSelect = {
  id: true,
  gymId: true,
  type: true,
  mediaUrl: true,
  thumbnailUrl: true,
  captionEn: true,
  captionAr: true,
  views: true,
  publishedAt: true,
} satisfies Prisma.GymPostSelect;

type ProfileRow = Prisma.GymGetPayload<{ select: typeof profileSelect }>;

function toProfile(row: ProfileRow): PortalProfile {
  return {
    gymId: row.id,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    brandColor: row.brandColor,
    logoUrl: row.logoUrl,
    coverUrl: row.coverUrl,
    bioEn: row.bioEn,
    bioAr: row.bioAr,
    instagram: row.instagram,
  };
}

@Injectable()
export class PrismaPortalProfileStore implements PortalProfileStore {
  constructor(private readonly prisma: PrismaService) {}

  async profile(gymId: string): Promise<PortalProfile> {
    return toProfile(
      await this.prisma.gym.findUniqueOrThrow({ where: { id: gymId }, select: profileSelect }),
    );
  }

  async update(gymId: string, changes: ProfileChanges): Promise<PortalProfile> {
    return toProfile(
      await this.prisma.gym.update({ where: { id: gymId }, data: changes, select: profileSelect }),
    );
  }

  async setImage(gymId: string, image: ProfileImage, url: string): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.gym.findUniqueOrThrow({
        where: { id: gymId },
        select: { coverUrl: true, logoUrl: true },
      });
      await tx.gym.update({
        where: { id: gymId },
        data: image === 'cover' ? { coverUrl: url } : { logoUrl: url },
      });
      return image === 'cover' ? before.coverUrl : before.logoUrl;
    });
  }

  posts(gymId: string): Promise<GymPost[]> {
    return this.prisma.gymPost.findMany({
      where: { gymId },
      orderBy: { publishedAt: 'desc' },
      select: postSelect,
    });
  }

  createPost(post: NewPost): Promise<GymPost> {
    return this.prisma.gymPost.create({
      data: post,
      select: postSelect,
    });
  }

  async deletePost(gymId: string, postId: string): Promise<GymPost | null> {
    const post = await this.prisma.gymPost.findFirst({
      where: { id: postId, gymId },
      select: postSelect,
    });
    if (post === null) return null;
    await this.prisma.gymPost.delete({ where: { id: postId } });
    return post;
  }
}
