import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  NotFoundException,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { type Response } from 'express';
import { ThrottlerGuard } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { ApiErrorDto } from '../../../common/presentation/api-error';
import { Public } from '../../../common/presentation/public.decorator';
import { type AccessTokenClaims } from '../../auth/domain/access-token-claims';
import { CurrentUser } from '../../auth/presentation/current-user.decorator';
import {
  GetGymProfileUseCase,
  GymPhotosUseCase,
  ListFollowingUseCase,
  ListGymPostsUseCase,
  RecordPostViewUseCase,
  RecordProfileViewUseCase,
  SetFollowUseCase,
} from '../application/gym-profile.use-cases';
import {
  type FollowState,
  type GymPhoto,
  type GymPost,
  type GymProfile,
} from '../domain/gym-profile';
import { FollowStateDto, GymPostDto, GymProfileDto } from './dto/gym-profile.dto';

/** Public gym pages: brand, bio, reels and photos. */
@ApiTags('gyms')
@Public()
@Controller('gyms')
export class GymsController {
  constructor(
    private readonly getProfile: GetGymProfileUseCase,
    private readonly listPosts: ListGymPostsUseCase,
    private readonly recordProfileView: RecordProfileViewUseCase,
    private readonly recordPostView: RecordPostViewUseCase,
    private readonly gymPhotos: GymPhotosUseCase,
  ) {}

  @Get(':gymId/photos')
  @ApiOkResponse({
    description:
      'Real photos from Google Places, each with its attribution (must be shown). Empty when not linked.',
  })
  photos(@Param('gymId') gymId: string, @Query('branch') branchId?: string): Promise<GymPhoto[]> {
    return this.gymPhotos.execute(gymId, branchId ?? null);
  }

  /** First real photo, as a redirect: lets lists use <img src=".../cover"> directly. */
  @Get(':gymId/cover')
  @ApiOkResponse({ description: '302 to the first Google Places photo, or 404' })
  async cover(@Param('gymId') gymId: string, @Res() res: Response): Promise<void> {
    const [first] = await this.gymPhotos.execute(gymId, null);
    if (first === undefined) throw new NotFoundException();
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.redirect(302, first.url);
  }

  @Get(':gymId')
  @ApiOkResponse({ type: GymProfileDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'GYM_NOT_FOUND' })
  profile(@Param('gymId') gymId: string): Promise<GymProfile> {
    return this.getProfile.execute(gymId);
  }

  @Get(':gymId/posts')
  @ApiOkResponse({ type: [GymPostDto], description: 'Newest first' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'GYM_NOT_FOUND' })
  posts(@Param('gymId') gymId: string): Promise<GymPost[]> {
    return this.listPosts.execute(gymId);
  }

  @Post(':gymId/views')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ThrottlerGuard)
  @ApiNoContentResponse({ description: 'Counts a gym page visit (portal analytics)' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'GYM_NOT_FOUND' })
  @ApiTooManyRequestsResponse({ type: ApiErrorDto, description: 'RATE_LIMITED' })
  async viewProfile(@Param('gymId') gymId: string): Promise<void> {
    await this.recordProfileView.execute(gymId);
  }

  @Post(':gymId/posts/:postId/views')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(ThrottlerGuard)
  @ApiNoContentResponse({ description: 'Counts a reel/photo view' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'POST_NOT_FOUND' })
  @ApiTooManyRequestsResponse({ type: ApiErrorDto, description: 'RATE_LIMITED' })
  async viewPost(@Param('gymId') gymId: string, @Param('postId') postId: string): Promise<void> {
    await this.recordPostView.execute(gymId, postId);
  }
}

/** Gyms the member follows (their new reels and offers, later in a feed and alerts). */
@ApiTags('gyms')
@ApiBearerAuth()
@Controller('me/following')
export class FollowingController {
  constructor(
    private readonly listFollowing: ListFollowingUseCase,
    private readonly setFollow: SetFollowUseCase,
  ) {}

  @Get()
  @ApiOkResponse({ type: [GymProfileDto], description: 'Newest follow first' })
  list(@CurrentUser() caller: AccessTokenClaims): Promise<GymProfile[]> {
    return this.listFollowing.execute(caller.userId);
  }

  @Put(':gymId')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: FollowStateDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'GYM_NOT_FOUND' })
  follow(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('gymId') gymId: string,
  ): Promise<FollowState> {
    return this.setFollow.execute(caller.userId, gymId, true);
  }

  @Delete(':gymId')
  @ApiOkResponse({ type: FollowStateDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'GYM_NOT_FOUND' })
  unfollow(
    @CurrentUser() caller: AccessTokenClaims,
    @Param('gymId') gymId: string,
  ): Promise<FollowState> {
    return this.setFollow.execute(caller.userId, gymId, false);
  }
}
