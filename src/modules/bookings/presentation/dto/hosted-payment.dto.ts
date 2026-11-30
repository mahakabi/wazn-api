import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

export class ConfirmHostedPaymentDto {
  @ApiProperty({
    example: 'b7a3f1c2-…',
    description: 'The payment id Moyasar returned (?id= on the return URL)',
  })
  @Matches(/^[A-Za-z0-9_-]{1,80}$/)
  paymentId!: string;
}
