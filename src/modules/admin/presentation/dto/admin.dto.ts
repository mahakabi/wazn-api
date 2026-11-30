import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

const RATE = /^(0(\.\d{1,3})?|1(\.0{1,3})?)$/;

export class PartnerStatusDto {
  @ApiProperty({ enum: ['CONTACTED', 'REJECTED'] })
  @IsIn(['CONTACTED', 'REJECTED'])
  status!: 'CONTACTED' | 'REJECTED';
}

export class ApprovePartnerDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) nameEn!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) nameAr!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(60) ownerName!: string;
  @ApiProperty() @IsEmail() @MaxLength(254) ownerEmail!: string;
  @ApiPropertyOptional({ example: '0.08', description: 'Omit for the default rate' })
  @IsOptional()
  @Matches(RATE)
  commissionRate?: string;
}

export class UpdateGymDto {
  @ApiPropertyOptional({ enum: ['DRAFT', 'LISTED', 'PARTNER'] })
  @IsOptional()
  @IsIn(['DRAFT', 'LISTED', 'PARTNER'])
  status?: 'DRAFT' | 'LISTED' | 'PARTNER';

  @ApiPropertyOptional({ type: String, nullable: true, description: 'null = default rate' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(RATE)
  commissionRate?: string | null;
}

export class AddBranchDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(60) district!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(60) city!: string;
  @ApiProperty({ enum: ['WOMEN', 'MEN', 'MIXED'] })
  @IsIn(['WOMEN', 'MEN', 'MIXED'])
  gender!: 'WOMEN' | 'MEN' | 'MIXED';
  @ApiProperty() @IsLatitude() lat!: number;
  @ApiProperty() @IsLongitude() lng!: number;
}

export class ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() gymId?: string;
  @ApiPropertyOptional({ example: '2026-11' }) @IsOptional() @IsString() period?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  resolved?: boolean;
}

export class RunInvoicesDto {
  @ApiProperty({ example: '2026-11' }) @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) period!: string;
}

export class PayInvoiceDto {
  @ApiProperty({ description: 'Bank transfer reference' })
  @IsString()
  @MinLength(3)
  @MaxLength(60)
  reference!: string;
}

export class SettingsDto {
  @ApiPropertyOptional({ example: '0.10' })
  @IsOptional()
  @Matches(RATE)
  defaultCommissionRate?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(60) codeValidityDays?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(365) priceFreshnessDays?: number;
}
