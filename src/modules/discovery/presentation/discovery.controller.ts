import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../../common/presentation/api-error';
import { type AccessTokenClaims } from '../../auth/domain/access-token-claims';
import { CurrentUser } from '../../auth/presentation/current-user.decorator';
import { Roles } from '../../auth/presentation/roles.decorator';
import { DiscoveryService } from '../application/discovery.service';
import {
  type DiscoveryRow,
  type DiscoveryStatus,
  type RunRow,
} from '../domain/ports/discovery-store';
import { type LoggedEvent } from '../domain/scout-event';
import { ApproveDiscoveryDto } from './dto/discovery.dto';

const STATUSES: readonly DiscoveryStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];

/** AI discovery: what the engine found on the web, and the admin's approve / reject. */
@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN (not an admin)' })
@Controller('admin/discoveries')
export class DiscoveryController {
  constructor(private readonly discovery: DiscoveryService) {}

  @Get()
  @ApiOkResponse({ description: 'Newest first. status defaults to PENDING' })
  list(@Query('status') status?: string): Promise<DiscoveryRow[]> {
    return this.discovery.list(STATUSES.find((value) => value === status) ?? 'PENDING');
  }

  @Get('runs')
  @ApiOkResponse({ description: 'Latest 10 runs, with "enabled" (AI) and "placesEnabled" flags' })
  async runs(): Promise<{ enabled: boolean; placesEnabled: boolean; runs: RunRow[] }> {
    return {
      enabled: this.discovery.enabled,
      placesEnabled: this.discovery.placesEnabled,
      runs: await this.discovery.runs(),
    };
  }

  @Get('runs/:runId/log')
  @ApiOkResponse({ description: 'Live events of a run from index ?after= on (poll while running)' })
  runLog(
    @Param('runId') runId: string,
    @Query('after') after?: string,
  ): Promise<{ finished: boolean; total: number; events: LoggedEvent[] }> {
    return this.discovery.runLog(runId, Number.parseInt(after ?? '0', 10) || 0);
  }

  @Post('run')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiAcceptedResponse({ description: 'Search started; it runs in the background (minutes)' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'DISCOVERY_RUNNING' })
  @ApiUnprocessableEntityResponse({ type: ApiErrorDto, description: 'AI_NOT_CONFIGURED' })
  run(): Promise<{ runId: string }> {
    return this.discovery.start('MANUAL');
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiUnprocessableEntityResponse({
    type: ApiErrorDto,
    description: 'DISCOVERY_INCOMPLETE, OFFER_INVALID, COUPON_TERMS_INVALID',
  })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'DISCOVERY_CLOSED, COUPON_CODE_TAKEN' })
  approve(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('id') id: string,
    @Body() body: ApproveDiscoveryDto,
  ): Promise<{ resultId: string }> {
    return this.discovery.approve(id, caller.userId, body);
  }

  @Post('link-places/:gymId')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    description: "Links the gym's branches to Google Maps places (pin, address, photos)",
  })
  @ApiUnprocessableEntityResponse({ type: ApiErrorDto, description: 'PLACES_NOT_CONFIGURED' })
  linkPlaces(@Param('gymId') gymId: string): Promise<{ linked: number; total: number }> {
    return this.discovery.linkPlaces(gymId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reject(@CurrentUser() caller: AccessTokenClaims, @Param('id') id: string): Promise<void> {
    await this.discovery.reject(id, caller.userId);
  }
}
