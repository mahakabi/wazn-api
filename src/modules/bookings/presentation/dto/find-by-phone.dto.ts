import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class FindByPhoneDto {
  @ApiProperty({ example: '0501234567', description: 'Saudi mobile; 05…, 5…, +9665… all work' })
  @IsString()
  @MaxLength(20)
  phone!: string;
}
