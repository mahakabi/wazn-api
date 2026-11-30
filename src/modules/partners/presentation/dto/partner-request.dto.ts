import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const TEXT_MAX = 120;
const MESSAGE_MAX = 1000;
const MAX_BRANCHES = 200;

export class PartnerRequestDto {
  @ApiProperty({ example: 'Pulse Fitness' })
  @IsString()
  @MinLength(2)
  @MaxLength(TEXT_MAX)
  gymName!: string;

  @ApiProperty({ example: 'Fahad Alqahtani' })
  @IsString()
  @MinLength(2)
  @MaxLength(TEXT_MAX)
  contactName!: string;

  @ApiProperty({ example: 'owner@pulse.sa' })
  @IsEmail()
  @MaxLength(TEXT_MAX)
  email!: string;

  @ApiProperty({ example: '0501234567' })
  @IsString()
  @MaxLength(20)
  phone!: string;

  @ApiProperty({ example: 'Riyadh' })
  @IsString()
  @MinLength(2)
  @MaxLength(TEXT_MAX)
  city!: string;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  @Max(MAX_BRANCHES)
  branchCount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(MESSAGE_MAX)
  message?: string;
}

export class PartnerRequestCreatedDto {
  @ApiProperty() id!: string;
}
