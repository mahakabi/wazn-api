import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../../common/presentation/api-error';
import { Roles } from '../../auth/presentation/roles.decorator';
import { MAX_IMAGE_BYTES } from '../../gym-portal/domain/media-file';
import { IntakeService, type IntakeResult } from '../application/intake.use-cases';
import { AddCouponDto, ExtractDto, QueueOfferDto } from './dto/intake.dto';

interface UploadedBlob {
  readonly buffer: Buffer;
  readonly size: number;
}

/** AI intake: read offers and codes from a gym's post; a person decides what happens next. */
@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN (not an admin)' })
@Controller('admin/intake')
export class IntakeController {
  constructor(private readonly intake: IntakeService) {}

  @Post('extract')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        gymId: { type: 'string' },
        text: { type: 'string' },
        url: { type: 'string' },
        image: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOkResponse({ description: 'Suggestions. Nothing is saved.' })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorDto,
    description: 'AI_NOT_CONFIGURED, AI_EXTRACTION_FAILED, SOURCE_UNREACHABLE',
  })
  extract(
    @Body() body: ExtractDto,
    @UploadedFile() image: UploadedBlob | undefined,
  ): Promise<IntakeResult> {
    return this.intake.extract({
      gymId: body.gymId,
      text: body.text ?? null,
      url: body.url ?? null,
      image: image === undefined ? null : { bytes: new Uint8Array(image.buffer), size: image.size },
    });
  }

  @Post('offers')
  @ApiCreatedResponse({ description: 'Added to the offer review queue (PENDING_REVIEW)' })
  @ApiUnprocessableEntityResponse({ type: ApiErrorDto, description: 'OFFER_INVALID' })
  queueOffer(@Body() body: QueueOfferDto): Promise<{ offerId: string }> {
    return this.intake.queueOffer(body);
  }

  @Post('coupons')
  @ApiCreatedResponse({ description: 'Added paused; the gym turns it on from its portal' })
  addCoupon(@Body() body: AddCouponDto): Promise<{ couponId: string }> {
    return this.intake.addCoupon(body);
  }
}
