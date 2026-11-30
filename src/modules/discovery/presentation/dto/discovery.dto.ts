import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ApproveDiscoveryDto {
  @ApiPropertyOptional({ description: 'Plan to attach an offer or price to (when not matched)' })
  @IsOptional()
  @IsString()
  planId?: string;

  @ApiPropertyOptional({ description: 'SAR; overrides what was read' })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  price?: number;

  @ApiPropertyOptional() @IsOptional() @IsString() @MinLength(3) @MaxLength(60) title?: string;

  @ApiPropertyOptional({ example: '2026-12-15', description: 'Last day (Riyadh)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endsOn?: string;

  @ApiPropertyOptional({ description: 'Arabic name for a new gym' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nameAr?: string;

  @ApiPropertyOptional({ enum: ['WOMEN', 'MEN', 'MIXED'] })
  @IsOptional()
  @IsIn(['WOMEN', 'MEN', 'MIXED'])
  gender?: 'WOMEN' | 'MEN' | 'MIXED';
}
