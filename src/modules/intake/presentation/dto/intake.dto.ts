import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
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
import {
  MAX_PASTED_CHARS,
  OFFER_SOURCES,
  type OfferSource,
} from '../../application/intake.use-cases';

const MAX_PRICE = 100_000;

export class ExtractDto {
  @ApiProperty() @IsString() @MinLength(1) gymId!: string;

  @ApiPropertyOptional({ description: 'Post caption or page text' })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_PASTED_CHARS)
  text?: string;

  @ApiPropertyOptional({
    description: 'Public link (website, post). Instagram often needs a login: paste text instead',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  url?: string;
}

export class QueueOfferDto {
  @ApiProperty() @IsString() planId!: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(60) title!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(MAX_PRICE) price!: number;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() startsAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() endsAt!: Date;
  @ApiProperty({ enum: OFFER_SOURCES }) @IsIn(OFFER_SOURCES) source!: OfferSource;
  @ApiProperty({ enum: ['high', 'low'] }) @IsIn(['high', 'low']) confidence!: 'high' | 'low';
}

export class AddCouponDto {
  @ApiProperty() @IsString() gymId!: string;
  @ApiProperty() @IsString() @Length(3, 20) code!: string;
  @ApiProperty({ enum: ['PERCENT', 'AMOUNT'] }) @IsIn(['PERCENT', 'AMOUNT']) kind!:
    'PERCENT' | 'AMOUNT';
  @ApiProperty() @IsInt() @Min(1) @Max(MAX_PRICE) value!: number;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() startsAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) @Type(() => Date) @IsDate() endsAt!: Date;
}
