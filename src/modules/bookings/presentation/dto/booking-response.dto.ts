import { ApiProperty } from '@nestjs/swagger';
import { BOOKING_STATUSES } from '../../domain/booking-status';
import { PAYMENT_METHODS } from '../../domain/payment-method';

export class BookingPlaceDto {
  @ApiProperty() gymId!: string;
  @ApiProperty() branchId!: string;
  @ApiProperty() district!: string;
  @ApiProperty() gymNameEn!: string;
  @ApiProperty() gymNameAr!: string;
}

export class MemberBookingDto {
  @ApiProperty() id!: string;
  @ApiProperty({ example: 'WZ-7K42' }) code!: string;
  @ApiProperty({ description: 'Render as a QR code' }) qrPayload!: string;
  @ApiProperty({ enum: BOOKING_STATUSES }) status!: string;
  @ApiProperty({ description: 'SAR, locked at booking' }) lockedPrice!: number;
  @ApiProperty({ description: 'SAR, locked at booking' }) joiningFee!: number;
  @ApiProperty({ description: 'SAR off the locked price from a gym coupon' }) discount!: number;
  @ApiProperty({ type: String, nullable: true }) couponCode!: string | null;
  @ApiProperty({ description: 'SAR charged in the app: lockedPrice − discount + joiningFee' })
  totalAmount!: number;
  @ApiProperty() offerApplied!: boolean;
  @ApiProperty() planId!: string;
  @ApiProperty() planMonths!: number;
  @ApiProperty({ type: String, format: 'date-time' }) expiresAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) confirmedAt!: Date | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) paidAt!: Date | null;
  @ApiProperty({ enum: PAYMENT_METHODS, nullable: true }) paymentMethod!: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) refundedAt!: Date | null;
  @ApiProperty({ type: BookingPlaceDto }) place!: BookingPlaceDto;
}

export class StaffBookingDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty({ enum: BOOKING_STATUSES }) status!: string;
  @ApiProperty({ description: 'SAR, locked at booking' }) lockedPrice!: number;
  @ApiProperty({
    type: Number,
    nullable: true,
    description: 'SAR already paid in the app (collect nothing); null = unpaid, do not admit',
  })
  paidAmount!: number | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) paidAt!: Date | null;
  @ApiProperty() planMonths!: number;
  @ApiProperty({ type: String, format: 'date-time' }) expiresAt!: Date;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) confirmedAt!: Date | null;
  @ApiProperty({ type: String, nullable: true }) memberFirstName!: string | null;
  @ApiProperty({ type: String, nullable: true, example: '05XX XXX 412' })
  memberMaskedPhone!: string | null;
  @ApiProperty({ type: BookingPlaceDto }) place!: BookingPlaceDto;
}
