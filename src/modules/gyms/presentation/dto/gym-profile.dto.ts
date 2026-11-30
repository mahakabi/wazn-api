import { ApiProperty } from '@nestjs/swagger';
import { GENDERS } from '../../../catalog/domain/catalog-types';
import { POST_TYPES } from '../../domain/gym-profile';

export class GymProfileBranchDto {
  @ApiProperty() id!: string;
  @ApiProperty() district!: string;
  @ApiProperty({ enum: GENDERS }) gender!: string;
  @ApiProperty({ type: String, nullable: true, description: 'Google Places id' })
  placeId!: string | null;
  @ApiProperty({ type: String, nullable: true }) address!: string | null;
}

export class GymProfileDto {
  @ApiProperty() id!: string;
  @ApiProperty() nameEn!: string;
  @ApiProperty() nameAr!: string;
  @ApiProperty({ enum: ['LISTED', 'PARTNER'] }) status!: string;
  @ApiProperty({ type: String, nullable: true, example: '#3DF2B0' }) brandColor!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'May be relative to the API host' })
  logoUrl!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'May be relative to the API host' })
  coverUrl!: string | null;
  @ApiProperty({ type: String, nullable: true }) bioEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) bioAr!: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Handle without @' })
  instagram!: string | null;
  @ApiProperty({ type: String, nullable: true }) website!: string | null;
  @ApiProperty() followerCount!: number;
  @ApiProperty() postCount!: number;
  @ApiProperty({ type: [GymProfileBranchDto] }) branches!: GymProfileBranchDto[];
}

export class GymPostDto {
  @ApiProperty() id!: string;
  @ApiProperty() gymId!: string;
  @ApiProperty({ enum: POST_TYPES }) type!: string;
  @ApiProperty({ description: 'Video for REEL, image for PHOTO; may be relative to the API host' })
  mediaUrl!: string;
  @ApiProperty({ type: String, nullable: true, description: 'Poster image for REEL' })
  thumbnailUrl!: string | null;
  @ApiProperty({ type: String, nullable: true }) captionEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) captionAr!: string | null;
  @ApiProperty() views!: number;
  @ApiProperty({ type: String, format: 'date-time' }) publishedAt!: Date;
}

export class FollowStateDto {
  @ApiProperty() gymId!: string;
  @ApiProperty() following!: boolean;
  @ApiProperty() followerCount!: number;
}
