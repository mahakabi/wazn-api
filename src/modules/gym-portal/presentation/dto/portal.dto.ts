import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsHexColor, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { BOOKING_STATUSES } from '../../../bookings/domain/booking-status';
import { POST_TYPES, type PostType } from '../../../gyms/domain/gym-profile';
import { PERMISSION_LIST } from '../../domain/permission-list';
import { STAFF_ROLES } from '../../domain/staff-access';

const BIO_MAX = 500;
const CAPTION_MAX = 300;
const INSTAGRAM_MAX = 30;

export class StaffAccessDto {
  @ApiProperty() staffId!: string;
  @ApiProperty({ enum: STAFF_ROLES }) role!: string;
  @ApiProperty() gymId!: string;
  @ApiProperty() gymNameEn!: string;
  @ApiProperty() gymNameAr!: string;
  @ApiProperty({ type: String, nullable: true }) branchId!: string | null;
  @ApiProperty({ type: String, nullable: true }) branchDistrict!: string | null;
}

export class PortalContextDto {
  @ApiProperty({ type: StaffAccessDto }) access!: StaffAccessDto;
  @ApiProperty({ enum: PERMISSION_LIST, isArray: true }) permissions!: string[];
}

export class DailyPointDto {
  @ApiProperty({ example: '2026-11-19' }) day!: string;
  @ApiProperty() profileViews!: number;
  @ApiProperty() postViews!: number;
  @ApiProperty() bookings!: number;
}

export class TopPostDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: POST_TYPES }) type!: string;
  @ApiProperty() previewUrl!: string;
  @ApiProperty({ type: String, nullable: true }) captionEn!: string | null;
  @ApiProperty() views!: number;
}

export class PortalBookingDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty({ enum: BOOKING_STATUSES }) status!: string;
  @ApiProperty() planMonths!: number;
  @ApiProperty({ description: 'SAR paid in the app' }) totalAmount!: number;
  @ApiProperty() branchDistrict!: string;
  @ApiProperty({ type: String, nullable: true }) memberFirstName!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '05XX XXX 412' })
  memberMaskedPhone!: string | null;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) paidAt!: Date | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) confirmedAt!: Date | null;
  @ApiProperty({ type: String, format: 'date-time' }) expiresAt!: Date;
}

export class PortalOverviewDto {
  @ApiProperty() periodDays!: number;
  @ApiProperty() followers!: number;
  @ApiProperty() newFollowers!: number;
  @ApiProperty() profileViews!: number;
  @ApiProperty() postViews!: number;
  @ApiProperty({ description: 'Paid bookings in the period' }) bookings!: number;
  @ApiProperty() checkIns!: number;
  @ApiProperty({ type: Number, nullable: true, description: 'bookings ÷ page views (0–1)' })
  conversionRate!: number | null;
  @ApiProperty({ description: 'SAR for bookings checked in during the period' }) sales!: number;
  @ApiProperty({ example: '599.00' }) commission!: string;
  @ApiProperty({ example: '5391.00' }) payout!: string;
  @ApiProperty({ type: [DailyPointDto] }) daily!: DailyPointDto[];
  @ApiProperty({ type: [TopPostDto] }) topPosts!: TopPostDto[];
  @ApiProperty({ type: [PortalBookingDto] }) recentBookings!: PortalBookingDto[];
}

export class PortalProfileDto {
  @ApiProperty() gymId!: string;
  @ApiProperty() nameEn!: string;
  @ApiProperty() nameAr!: string;
  @ApiProperty({ type: String, nullable: true }) brandColor!: string | null;
  @ApiProperty({ type: String, nullable: true }) logoUrl!: string | null;
  @ApiProperty({ type: String, nullable: true }) coverUrl!: string | null;
  @ApiProperty({ type: String, nullable: true }) bioEn!: string | null;
  @ApiProperty({ type: String, nullable: true }) bioAr!: string | null;
  @ApiProperty({ type: String, nullable: true }) instagram!: string | null;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ type: String, nullable: true, example: '#FF5A36' })
  @IsOptional()
  @IsHexColor()
  brandColor?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BIO_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(BIO_MAX)
  bioEn?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: BIO_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(BIO_MAX)
  bioAr?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'pulsefitness.sa' })
  @IsOptional()
  @Matches(/^@?[A-Za-z0-9._]{0,30}$/)
  @MaxLength(INSTAGRAM_MAX + 1)
  instagram?: string | null;
}

export class BookingsQueryDto {
  @ApiPropertyOptional({ enum: BOOKING_STATUSES })
  @IsOptional()
  @IsIn(BOOKING_STATUSES)
  status?: (typeof BOOKING_STATUSES)[number];
}

/** Multipart text fields of a new post; the files are `media` and `thumbnail`. */
export class CreatePostDto {
  @ApiProperty({ enum: POST_TYPES })
  @IsIn(POST_TYPES)
  type!: PostType;

  @ApiPropertyOptional({ maxLength: CAPTION_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(CAPTION_MAX)
  captionEn?: string;

  @ApiPropertyOptional({ maxLength: CAPTION_MAX })
  @IsOptional()
  @IsString()
  @MaxLength(CAPTION_MAX)
  captionAr?: string;
}
