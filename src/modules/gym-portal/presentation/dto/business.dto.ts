import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { STAFF_ROLES, type StaffRole } from '../../domain/staff-access';

const MAX_PRICE = 100_000;
const MAX_DAYS = 365;
export const PLAN_MONTHS = [1, 3, 6, 12] as const;

export class PlanTermsDto {
  @ApiProperty({ description: 'SAR, first term' }) @IsInt() @Min(1) @Max(MAX_PRICE) price!: number;
  @ApiProperty({ description: 'SAR, each renewal' })
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  renewalPrice!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(MAX_PRICE) joiningFee!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(MAX_DAYS) freezeDays!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(MAX_DAYS) refundDays!: number;
}

export class CreatePlanDto extends PlanTermsDto {
  @ApiProperty() @IsString() branchId!: string;
  @ApiProperty({ enum: PLAN_MONTHS }) @IsIn(PLAN_MONTHS) months!: number;
}

export class CreateOfferDto {
  @ApiProperty() @IsString() planId!: string;
  @ApiProperty({ example: 'National Day offer' })
  @IsString()
  @MinLength(3)
  @MaxLength(60)
  title!: string;
  @ApiProperty({ description: 'SAR, lower than the plan price' })
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  price!: number;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() startsAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() endsAt!: Date;
}

export class CreateCouponDto {
  @ApiProperty({ example: 'SUMMER25', description: '3–20 letters/digits' })
  @IsString()
  @Length(3, 20)
  code!: string;
  @ApiProperty({ enum: ['PERCENT', 'AMOUNT'] }) @IsIn(['PERCENT', 'AMOUNT']) kind!:
    'PERCENT' | 'AMOUNT';
  @ApiProperty({ description: 'Percent (1–90) or SAR' })
  @IsInt()
  @Min(1)
  @Max(MAX_PRICE)
  value!: number;
  @ApiPropertyOptional({ description: 'Omit for unlimited' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  maxRedemptions?: number;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() startsAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() endsAt!: Date;
}

export class SetCouponActiveDto {
  @ApiProperty() @IsBoolean() active!: boolean;
}

export class StaffPlacementDto {
  @ApiProperty({ enum: STAFF_ROLES }) @IsIn(STAFF_ROLES) role!: StaffRole;
  @ApiPropertyOptional({ description: 'Omit for every branch' })
  @IsOptional()
  @IsString()
  branchId?: string;
}

export class InviteStaffDto extends StaffPlacementDto {
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(60) name!: string;
}
