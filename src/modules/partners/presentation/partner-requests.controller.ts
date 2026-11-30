import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../../common/presentation/api-error';
import { Public } from '../../../common/presentation/public.decorator';
import { SubmitPartnerRequestUseCase } from '../application/submit-partner-request.use-case';
import { PartnerRequestCreatedDto, PartnerRequestDto } from './dto/partner-request.dto';

@ApiTags('partners')
@Public()
@Controller('partner-requests')
export class PartnerRequestsController {
  constructor(private readonly submit: SubmitPartnerRequestUseCase) {}

  @Post()
  @UseGuards(ThrottlerGuard)
  @ApiCreatedResponse({ type: PartnerRequestCreatedDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'VALIDATION_FAILED, INVALID_PHONE' })
  @ApiTooManyRequestsResponse({ type: ApiErrorDto, description: 'RATE_LIMITED' })
  async create(@Body() body: PartnerRequestDto): Promise<{ id: string }> {
    const id = await this.submit.execute({
      gymName: body.gymName,
      contactName: body.contactName,
      email: body.email,
      phone: body.phone,
      city: body.city,
      branchCount: body.branchCount,
      message: body.message ?? null,
    });
    return { id };
  }
}
