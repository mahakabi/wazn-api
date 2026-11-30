import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class ApplyCouponDto {
  @ApiProperty({ example: 'SUMMER25', description: 'Case-insensitive' })
  @IsString()
  @Length(3, 20)
  readonly code!: string;
}
