import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../../common/presentation/api-error';
import { type AccessTokenClaims } from '../../auth/domain/access-token-claims';
import { CurrentUser } from '../../auth/presentation/current-user.decorator';
import { Roles } from '../../auth/presentation/roles.decorator';
import { type StoredOfferStatus } from '../../offers/domain/offer';
import { AdminService } from '../application/admin.use-cases';
import {
  type AdminBooking,
  type AdminGym,
  type AdminInvoice,
  type AdminOffer,
  type AdminOverview,
  type AdminPartnerRequest,
  type AdminReport,
  type AdminSettings,
  type AdminStalePlan,
  type InvoiceRunResult,
  type PartnerRequestStatus,
} from '../domain/admin-views';
import {
  AddBranchDto,
  ApprovePartnerDto,
  ListQueryDto,
  PartnerStatusDto,
  PayInvoiceDto,
  RunInvoicesDto,
  SettingsDto,
  UpdateGymDto,
} from './dto/admin.dto';

const REQUEST_STATUSES: readonly string[] = ['NEW', 'CONTACTED', 'APPROVED', 'REJECTED'];
const OFFER_STATUSES: readonly StoredOfferStatus[] = [
  'PENDING_REVIEW',
  'SCHEDULED',
  'LIVE',
  'ENDED',
  'REJECTED',
];

/** Wazn's own dashboard. */
@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN (not an admin)' })
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  overview(): Promise<AdminOverview> {
    return this.admin.overview();
  }

  @Get('partner-requests')
  partnerRequests(@Query() query: ListQueryDto): Promise<AdminPartnerRequest[]> {
    const status =
      query.status !== undefined && REQUEST_STATUSES.includes(query.status)
        ? (query.status as PartnerRequestStatus)
        : null;
    return this.admin.partnerRequests(status);
  }

  @Patch('partner-requests/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async setRequestStatus(@Param('id') id: string, @Body() body: PartnerStatusDto): Promise<void> {
    await this.admin.setPartnerRequestStatus(id, body.status);
  }

  @Post('partner-requests/:id/approve')
  @ApiConflictResponse({ type: ApiErrorDto, description: 'EMAIL_IN_USE, PARTNER_REQUEST_CLOSED' })
  approve(@Param('id') id: string, @Body() body: ApprovePartnerDto): Promise<{ gymId: string }> {
    return this.admin.approvePartnerRequest(id, {
      nameEn: body.nameEn,
      nameAr: body.nameAr,
      ownerName: body.ownerName,
      ownerEmail: body.ownerEmail,
      commissionRate: body.commissionRate ?? null,
    });
  }

  @Get('gyms')
  gyms(): Promise<AdminGym[]> {
    return this.admin.gyms();
  }

  @Patch('gyms/:gymId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async updateGym(@Param('gymId') gymId: string, @Body() body: UpdateGymDto): Promise<void> {
    await this.admin.updateGym(gymId, {
      ...(body.status === undefined ? {} : { status: body.status }),
      ...(body.commissionRate === undefined ? {} : { commissionRate: body.commissionRate }),
    });
  }

  @Post('gyms/:gymId/branches')
  addBranch(
    @Param('gymId') gymId: string,
    @Body() body: AddBranchDto,
  ): Promise<{ branchId: string }> {
    return this.admin.addBranch({
      gymId,
      district: body.district.trim(),
      city: body.city.trim(),
      gender: body.gender,
      lat: body.lat,
      lng: body.lng,
    });
  }

  @Get('plans/stale')
  stalePlans(): Promise<AdminStalePlan[]> {
    return this.admin.stalePlans();
  }

  @Post('plans/:planId/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  async verifyPlan(@Param('planId') planId: string): Promise<void> {
    await this.admin.verifyPlan(planId);
  }

  @Get('offers')
  offers(@Query() query: ListQueryDto): Promise<AdminOffer[]> {
    const status = OFFER_STATUSES.find((value) => value === query.status);
    return this.admin.offers(status === undefined ? ['PENDING_REVIEW'] : [status]);
  }

  @Post('offers/:offerId/approve')
  @HttpCode(HttpStatus.OK)
  @ApiUnprocessableEntityResponse({
    type: ApiErrorDto,
    description: 'OFFER_INVALID (details.reason)',
  })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'OFFER_NOT_PENDING' })
  approveOffer(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('offerId') offerId: string,
  ): Promise<AdminOffer> {
    return this.admin.approveOffer(offerId, caller.userId);
  }

  @Post('offers/:offerId/reject')
  @HttpCode(HttpStatus.NO_CONTENT)
  async rejectOffer(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('offerId') offerId: string,
  ): Promise<void> {
    await this.admin.rejectOffer(offerId, caller.userId);
  }

  @Get('bookings')
  bookings(@Query() query: ListQueryDto): Promise<AdminBooking[]> {
    return this.admin.bookings({ status: query.status ?? null, gymId: query.gymId ?? null });
  }

  @Get('invoices')
  invoices(@Query() query: ListQueryDto): Promise<AdminInvoice[]> {
    return this.admin.invoices(query.period ?? null);
  }

  @Post('invoices/run')
  @HttpCode(HttpStatus.OK)
  runInvoices(@Body() body: RunInvoicesDto): Promise<InvoiceRunResult> {
    return this.admin.runInvoices(body.period);
  }

  @Post('invoices/:invoiceId/pay')
  @HttpCode(HttpStatus.NO_CONTENT)
  async payInvoice(
    @Param('invoiceId') invoiceId: string,
    @Body() body: PayInvoiceDto,
  ): Promise<void> {
    await this.admin.markInvoicePaid(invoiceId, body.reference);
  }

  @Get('reports')
  reports(@Query() query: ListQueryDto): Promise<AdminReport[]> {
    return this.admin.reports(query.resolved ?? false);
  }

  @Post('reports/:reportId/resolve')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resolveReport(@Param('reportId') reportId: string): Promise<void> {
    await this.admin.resolveReport(reportId);
  }

  @Get('settings')
  settings(): Promise<AdminSettings> {
    return this.admin.settings();
  }

  @Put('settings')
  saveSettings(@Body() body: SettingsDto): Promise<AdminSettings> {
    return this.admin.saveSettings({
      ...(body.defaultCommissionRate === undefined
        ? {}
        : { defaultCommissionRate: body.defaultCommissionRate }),
      ...(body.codeValidityDays === undefined ? {} : { codeValidityDays: body.codeValidityDays }),
      ...(body.priceFreshnessDays === undefined
        ? {}
        : { priceFreshnessDays: body.priceFreshnessDays }),
    });
  }
}
