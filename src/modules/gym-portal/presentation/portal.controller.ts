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
  Query,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../../common/presentation/api-error';
import { type AccessTokenClaims } from '../../auth/domain/access-token-claims';
import { CurrentUser } from '../../auth/presentation/current-user.decorator';
import { Roles } from '../../auth/presentation/roles.decorator';
import { type GymPost } from '../../gyms/domain/gym-profile';
import { GymPostDto } from '../../gyms/presentation/dto/gym-profile.dto';
import {
  GetOverviewUseCase,
  GetPortalContextUseCase,
  ListPortalBookingsUseCase,
} from '../application/portal.use-cases';
import {
  CreatePostUseCase,
  DeletePostUseCase,
  GetPortalProfileUseCase,
  ListPortalPostsUseCase,
  UpdatePortalProfileUseCase,
  UploadProfileImageUseCase,
} from '../application/profile.use-cases';
import { MAX_VIDEO_BYTES, type MediaFile } from '../domain/media-file';
import {
  type PortalBooking,
  type PortalContext,
  type PortalOverview,
  type PortalProfile,
} from '../domain/portal-views';
import { type ProfileImage } from '../domain/ports/portal-profile-store';
import {
  BookingsQueryDto,
  CreatePostDto,
  PortalBookingDto,
  PortalContextDto,
  PortalOverviewDto,
  PortalProfileDto,
  UpdateProfileDto,
} from './dto/portal.dto';

/** The part of Multer's in-memory file the portal reads. */
interface UploadedBlob {
  readonly buffer: Buffer;
  readonly size: number;
}

function toMediaFile(file: UploadedBlob | undefined): MediaFile | null {
  return file === undefined ? null : { bytes: new Uint8Array(file.buffer), size: file.size };
}

/** Uploads are size-checked again per kind in the domain; this caps the request itself. */
const UPLOAD_LIMITS = { limits: { fileSize: MAX_VIDEO_BYTES, files: 2 } };

const EMPTY_FILE: MediaFile = { bytes: new Uint8Array(), size: 0 };

/** The gym portal: overview, bookings, the public profile and its reels/photos. */
@ApiTags('gym portal')
@ApiBearerAuth()
@Roles('GYM_STAFF')
@ApiForbiddenResponse({
  type: ApiErrorDto,
  description: 'FORBIDDEN, NOT_GYM_STAFF, PORTAL_PERMISSION_DENIED',
})
@Controller('gym')
export class PortalController {
  constructor(
    private readonly context: GetPortalContextUseCase,
    private readonly overview: GetOverviewUseCase,
    private readonly listBookings: ListPortalBookingsUseCase,
    private readonly getProfile: GetPortalProfileUseCase,
    private readonly updateProfile: UpdatePortalProfileUseCase,
    private readonly uploadImage: UploadProfileImageUseCase,
    private readonly listPosts: ListPortalPostsUseCase,
    private readonly createPost: CreatePostUseCase,
    private readonly deletePost: DeletePostUseCase,
  ) {}

  @Get('me')
  @ApiOkResponse({ type: PortalContextDto })
  me(@CurrentUser() caller: AccessTokenClaims): Promise<PortalContext> {
    return this.context.execute(caller.userId);
  }

  @Get('overview')
  @ApiOkResponse({ type: PortalOverviewDto, description: 'Last 30 days' })
  getOverview(@CurrentUser() caller: AccessTokenClaims): Promise<PortalOverview> {
    return this.overview.execute(caller.userId);
  }

  @Get('bookings')
  @ApiOkResponse({ type: [PortalBookingDto], description: 'Newest first, paid bookings only' })
  bookings(
    @CurrentUser() caller: AccessTokenClaims,
    @Query() query: BookingsQueryDto,
  ): Promise<PortalBooking[]> {
    return this.listBookings.execute(caller.userId, query.status ?? null);
  }

  @Get('profile')
  @ApiOkResponse({ type: PortalProfileDto })
  profile(@CurrentUser() caller: AccessTokenClaims): Promise<PortalProfile> {
    return this.getProfile.execute(caller.userId);
  }

  @Patch('profile')
  @ApiOkResponse({ type: PortalProfileDto })
  patchProfile(
    @CurrentUser() caller: AccessTokenClaims,
    @Body() body: UpdateProfileDto,
  ): Promise<PortalProfile> {
    return this.updateProfile.execute(caller.userId, body);
  }

  @Post('profile/:image')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', UPLOAD_LIMITS))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  @ApiOkResponse({ type: PortalProfileDto, description: ':image is `cover` or `logo`' })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'UNSUPPORTED_MEDIA, MEDIA_TOO_LARGE' })
  upload(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('image') image: string,
    @UploadedFile() file: UploadedBlob | undefined,
  ): Promise<PortalProfile> {
    const target: ProfileImage = image === 'logo' ? 'logo' : 'cover';
    return this.uploadImage.execute(caller.userId, target, toMediaFile(file) ?? EMPTY_FILE);
  }

  @Get('posts')
  @ApiOkResponse({ type: [GymPostDto], description: 'Newest first' })
  posts(@CurrentUser() caller: AccessTokenClaims): Promise<GymPost[]> {
    return this.listPosts.execute(caller.userId);
  }

  @Post('posts')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'media', maxCount: 1 },
        { name: 'thumbnail', maxCount: 1 },
      ],
      UPLOAD_LIMITS,
    ),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['type', 'media'],
      properties: {
        type: { type: 'string', enum: ['REEL', 'PHOTO'] },
        captionEn: { type: 'string' },
        captionAr: { type: 'string' },
        media: { type: 'string', format: 'binary', description: 'MP4 for REEL, image for PHOTO' },
        thumbnail: { type: 'string', format: 'binary', description: 'Poster image (REEL)' },
      },
    },
  })
  @ApiCreatedResponse({ type: GymPostDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'UNSUPPORTED_MEDIA, MEDIA_TOO_LARGE' })
  create(
    @CurrentUser() caller: AccessTokenClaims,
    @Body() body: CreatePostDto,
    @UploadedFiles()
    files: { media?: UploadedBlob[]; thumbnail?: UploadedBlob[] } | undefined,
  ): Promise<GymPost> {
    return this.createPost.execute(caller.userId, {
      type: body.type,
      media: toMediaFile(files?.media?.[0]) ?? EMPTY_FILE,
      thumbnail: toMediaFile(files?.thumbnail?.[0]),
      captionEn: body.captionEn ?? null,
      captionAr: body.captionAr ?? null,
    });
  }

  @Delete('posts/:postId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('postId') postId: string,
  ): Promise<void> {
    await this.deletePost.execute(caller.userId, postId);
  }
}
