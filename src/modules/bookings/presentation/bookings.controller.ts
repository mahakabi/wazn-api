import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../../common/presentation/api-error';
import { type AccessTokenClaims } from '../../auth/domain/access-token-claims';
import { CurrentUser } from '../../auth/presentation/current-user.decorator';
import { ApplyCouponUseCase, RemoveCouponUseCase } from '../application/booking-coupon.use-cases';
import { CancelBookingUseCase } from '../application/cancel-booking.use-case';
import { CreateBookingUseCase } from '../application/create-booking.use-case';
import { GetMyBookingUseCase } from '../application/get-my-booking.use-case';
import { ListMyBookingsUseCase } from '../application/list-my-bookings.use-case';
import { PayBookingUseCase } from '../application/pay-booking.use-case';
import { type MemberBookingView } from '../domain/booking-views';
import { PAYMENT_GATEWAY, type PaymentGateway } from '../domain/ports/payment-gateway';
import { MemberBookingDto } from './dto/booking-response.dto';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ApplyCouponDto } from './dto/apply-coupon.dto';
import { ConfirmHostedPaymentDto } from './dto/hosted-payment.dto';
import { PayBookingDto } from './dto/pay-booking.dto';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller()
export class BookingsController {
  constructor(
    private readonly createBooking: CreateBookingUseCase,
    private readonly listMyBookings: ListMyBookingsUseCase,
    private readonly getMyBooking: GetMyBookingUseCase,
    private readonly cancelBooking: CancelBookingUseCase,
    private readonly payBooking: PayBookingUseCase,
    private readonly applyCoupon: ApplyCouponUseCase,
    private readonly removeCoupon: RemoveCouponUseCase,
    @Inject(PAYMENT_GATEWAY) private readonly payments: PaymentGateway,
  ) {}

  @Post('bookings/:id/coupon')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: MemberBookingDto, description: 'Discount applied; pay the new total' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'BOOKING_NOT_FOUND' })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorDto,
    description: 'COUPON_INVALID (details.reason), BOOKING_EXPIRED, BOOKING_CANCELLED',
  })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'BOOKING_ALREADY_PAID' })
  addCoupon(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id') id: string,
    @Body() body: ApplyCouponDto,
  ): Promise<MemberBookingView> {
    return this.applyCoupon.execute(caller.userId, id, body.code);
  }

  @Delete('bookings/:id/coupon')
  @ApiOkResponse({ type: MemberBookingDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'BOOKING_ALREADY_PAID' })
  dropCoupon(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id') id: string,
  ): Promise<MemberBookingView> {
    return this.removeCoupon.execute(caller.userId, id);
  }

  @Post('bookings')
  @ApiCreatedResponse({ type: MemberBookingDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PLAN_NOT_FOUND' })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorDto,
    description: 'GYM_NOT_PARTNER, PHONE_REQUIRED',
  })
  @ApiConflictResponse({
    type: ApiErrorDto,
    description: 'ACTIVE_BOOKING_EXISTS (details.bookingId)',
  })
  create(
    @CurrentUser() caller: AccessTokenClaims,
    @Body() body: CreateBookingDto,
  ): Promise<MemberBookingView> {
    return this.createBooking.execute(caller.userId, body.planId);
  }

  @Get('me/bookings')
  @ApiOkResponse({ type: [MemberBookingDto], description: 'Newest first' })
  list(@CurrentUser() caller: AccessTokenClaims): Promise<MemberBookingView[]> {
    return this.listMyBookings.execute(caller.userId);
  }

  @Get('me/bookings/:id')
  @ApiOkResponse({ type: MemberBookingDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'BOOKING_NOT_FOUND' })
  get(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id') id: string,
  ): Promise<MemberBookingView> {
    return this.getMyBooking.execute(caller.userId, id);
  }

  @Post('bookings/:id/pay')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: MemberBookingDto, description: 'Paid: status ISSUED, code valid' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'BOOKING_NOT_FOUND' })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorDto,
    description: 'PAYMENT_DECLINED, BOOKING_EXPIRED (payment window passed), BOOKING_CANCELLED',
  })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'BOOKING_ALREADY_PAID' })
  pay(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id') id: string,
    @Body() body: PayBookingDto,
  ): Promise<MemberBookingView> {
    return this.payBooking.execute(caller.userId, id, {
      method: body.method,
      cardNumber: body.method === 'APPLE_PAY' ? null : (body.cardNumber ?? null),
    });
  }

  @Post('bookings/:id/pay/hosted')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: MemberBookingDto,
    description: 'Checks the Moyasar payment (paid, SAR, this booking, this total), then issues',
  })
  @ApiUnprocessableEntityResponse({ type: ApiErrorDto, description: 'PAYMENT_DECLINED' })
  payHosted(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id') id: string,
    @Body() body: ConfirmHostedPaymentDto,
  ): Promise<MemberBookingView> {
    return this.payBooking.confirmHosted(caller.userId, id, body.paymentId);
  }

  @Get('payments/checkout')
  @ApiOkResponse({
    description:
      '{ provider: "moyasar", publishableKey } or { provider: "test" } (built-in test checkout)',
  })
  checkout(): { provider: 'moyasar'; publishableKey: string } | { provider: 'test' } {
    return this.payments.hostedCheckout ?? { provider: 'test' };
  }

  @Post('bookings/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: MemberBookingDto, description: 'Paid bookings are refunded in full' })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorDto,
    description: 'BOOKING_EXPIRED, BOOKING_CANCELLED',
  })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'BOOKING_ALREADY_CONFIRMED' })
  cancel(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id') id: string,
  ): Promise<MemberBookingView> {
    return this.cancelBooking.execute(caller.userId, id);
  }
}
