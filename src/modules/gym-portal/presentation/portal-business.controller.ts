import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../../common/presentation/api-error';
import { type AccessTokenClaims } from '../../auth/domain/access-token-claims';
import { CurrentUser } from '../../auth/presentation/current-user.decorator';
import { Roles } from '../../auth/presentation/roles.decorator';
import {
  CreateCouponUseCase,
  DeleteCouponUseCase,
  ListCouponsUseCase,
  SetCouponActiveUseCase,
} from '../application/coupons.use-cases';
import { GetInvoiceUseCase, GetPayoutsUseCase } from '../application/payouts.use-cases';
import {
  CreatePlanUseCase,
  ListPricingUseCase,
  SubmitOfferUseCase,
  UpdatePlanUseCase,
  WithdrawOfferUseCase,
} from '../application/pricing.use-cases';
import {
  InviteStaffUseCase,
  ListStaffUseCase,
  RemoveStaffUseCase,
  UpdateStaffUseCase,
} from '../application/staff.use-cases';
import {
  type PortalBranchPricing,
  type PortalCoupon,
  type PortalInvoiceDetail,
  type PortalOffer,
  type PortalPayouts,
  type PortalStaffMember,
} from '../domain/business-views';
import {
  CreateCouponDto,
  CreateOfferDto,
  CreatePlanDto,
  InviteStaffDto,
  PlanTermsDto,
  SetCouponActiveDto,
  StaffPlacementDto,
} from './dto/business.dto';
import { type PlanTerms } from '../domain/ports/portal-business-store';

function terms(body: PlanTermsDto): PlanTerms {
  return {
    price: body.price,
    renewalPrice: body.renewalPrice,
    joiningFee: body.joiningFee,
    freezeDays: body.freezeDays,
    refundDays: body.refundDays,
  };
}

/** Portal business pages: prices & offers, coupons, payouts, team. */
@ApiTags('gym portal')
@ApiBearerAuth()
@Roles('GYM_STAFF')
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'NOT_GYM_STAFF, PORTAL_PERMISSION_DENIED' })
@Controller('gym')
export class PortalBusinessController {
  constructor(
    private readonly listPricing: ListPricingUseCase,
    private readonly updatePlan: UpdatePlanUseCase,
    private readonly createPlan: CreatePlanUseCase,
    private readonly submitOffer: SubmitOfferUseCase,
    private readonly withdrawOffer: WithdrawOfferUseCase,
    private readonly listCoupons: ListCouponsUseCase,
    private readonly createCoupon: CreateCouponUseCase,
    private readonly setCouponActive: SetCouponActiveUseCase,
    private readonly deleteCoupon: DeleteCouponUseCase,
    private readonly getPayouts: GetPayoutsUseCase,
    private readonly getInvoice: GetInvoiceUseCase,
    private readonly listStaff: ListStaffUseCase,
    private readonly inviteStaff: InviteStaffUseCase,
    private readonly updateStaff: UpdateStaffUseCase,
    private readonly removeStaff: RemoveStaffUseCase,
  ) {}

  @Get('pricing')
  @ApiOkResponse({ description: 'Branches in scope with plans and their offers' })
  pricing(@CurrentUser() caller: AccessTokenClaims): Promise<PortalBranchPricing[]> {
    return this.listPricing.execute(caller.userId);
  }

  @Put('plans/:planId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Saved and marked verified now' })
  async savePlan(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('planId') planId: string,
    @Body() body: PlanTermsDto,
  ): Promise<void> {
    await this.updatePlan.execute(caller.userId, planId, terms(body));
  }

  @Post('plans')
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PLAN_EXISTS' })
  async addPlan(
    @CurrentUser() caller: AccessTokenClaims,
    @Body() body: CreatePlanDto,
  ): Promise<{ id: string }> {
    return {
      id: await this.createPlan.execute(caller.userId, body.branchId, body.months, terms(body)),
    };
  }

  @Post('offers')
  @ApiUnprocessableEntityResponse({
    type: ApiErrorDto,
    description: 'OFFER_INVALID (details.reason)',
  })
  offer(
    @CurrentUser() caller: AccessTokenClaims,
    @Body() body: CreateOfferDto,
  ): Promise<PortalOffer> {
    return this.submitOffer.execute(caller.userId, body);
  }

  @Delete('offers/:offerId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Pending: withdrawn. Live: ended now.' })
  async endOffer(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('offerId') offerId: string,
  ): Promise<void> {
    await this.withdrawOffer.execute(caller.userId, offerId);
  }

  @Get('coupons')
  coupons(@CurrentUser() caller: AccessTokenClaims): Promise<PortalCoupon[]> {
    return this.listCoupons.execute(caller.userId);
  }

  @Post('coupons')
  @ApiConflictResponse({ type: ApiErrorDto, description: 'COUPON_CODE_TAKEN' })
  addCoupon(
    @CurrentUser() caller: AccessTokenClaims,
    @Body() body: CreateCouponDto,
  ): Promise<PortalCoupon> {
    return this.createCoupon.execute(caller.userId, {
      code: body.code,
      kind: body.kind,
      value: body.value,
      maxRedemptions: body.maxRedemptions ?? null,
      startsAt: body.startsAt,
      endsAt: body.endsAt,
    });
  }

  @Patch('coupons/:couponId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async toggleCoupon(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('couponId') couponId: string,
    @Body() body: SetCouponActiveDto,
  ): Promise<void> {
    await this.setCouponActive.execute(caller.userId, couponId, body.active);
  }

  @Delete('coupons/:couponId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Used coupons are paused instead of deleted' })
  async dropCoupon(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('couponId') couponId: string,
  ): Promise<void> {
    await this.deleteCoupon.execute(caller.userId, couponId);
  }

  @Get('payouts')
  payouts(@CurrentUser() caller: AccessTokenClaims): Promise<PortalPayouts> {
    return this.getPayouts.execute(caller.userId);
  }

  @Get('payouts/:invoiceId')
  invoice(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('invoiceId') invoiceId: string,
  ): Promise<PortalInvoiceDetail> {
    return this.getInvoice.execute(caller.userId, invoiceId);
  }

  @Get('staff')
  staff(@CurrentUser() caller: AccessTokenClaims): Promise<PortalStaffMember[]> {
    return this.listStaff.execute(caller.userId);
  }

  @Post('staff')
  @ApiConflictResponse({ type: ApiErrorDto, description: 'EMAIL_IN_USE, STAFF_EXISTS' })
  invite(
    @CurrentUser() caller: AccessTokenClaims,
    @Body() body: InviteStaffDto,
  ): Promise<PortalStaffMember> {
    return this.inviteStaff.execute(caller.userId, {
      email: body.email,
      name: body.name,
      role: body.role,
      branchId: body.branchId ?? null,
    });
  }

  @Patch('staff/:staffId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiUnprocessableEntityResponse({ type: ApiErrorDto, description: 'STAFF_CHANGE_NOT_ALLOWED' })
  async place(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('staffId') staffId: string,
    @Body() body: StaffPlacementDto,
  ): Promise<void> {
    await this.updateStaff.execute(caller.userId, staffId, {
      role: body.role,
      branchId: body.branchId ?? null,
    });
  }

  @Delete('staff/:staffId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiUnprocessableEntityResponse({ type: ApiErrorDto, description: 'STAFF_CHANGE_NOT_ALLOWED' })
  async remove(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('staffId') staffId: string,
  ): Promise<void> {
    await this.removeStaff.execute(caller.userId, staffId);
  }
}
