import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, Matches, ValidateIf } from 'class-validator';
import { PAYMENT_METHODS, type PaymentMethod } from '../../domain/payment-method';

export class PayBookingDto {
  @ApiProperty({ enum: PAYMENT_METHODS })
  @IsIn(PAYMENT_METHODS)
  method!: PaymentMethod;

  @ApiPropertyOptional({
    example: '4111111111111111',
    description:
      'MADA / CARD only. Mock gateway: any number is approved except ones ending in 0002',
  })
  @ValidateIf((dto: PayBookingDto) => dto.method !== 'APPLE_PAY')
  @Matches(/^\d{12,19}$/)
  @IsOptional()
  cardNumber?: string;
}
