import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import {
  GetGymProfileUseCase,
  GymPhotosUseCase,
  ListFollowingUseCase,
  ListGymPostsUseCase,
  RecordPostViewUseCase,
  RecordProfileViewUseCase,
  SetFollowUseCase,
} from './application/gym-profile.use-cases';
import { GYM_PROFILE_REPOSITORY } from './domain/gym-profile-repository';
import { PrismaGymProfileRepository } from './infrastructure/prisma-gym-profile.repository';
import { FollowingController, GymsController } from './presentation/gyms.controller';

/** View counters are public, so they're rate-limited per client. */
const VIEW_THROTTLE = { ttl: 60_000, limit: 120 };

@Module({
  imports: [ThrottlerModule.forRoot([VIEW_THROTTLE])],
  controllers: [GymsController, FollowingController],
  providers: [
    GetGymProfileUseCase,
    GymPhotosUseCase,
    ListGymPostsUseCase,
    SetFollowUseCase,
    ListFollowingUseCase,
    RecordProfileViewUseCase,
    RecordPostViewUseCase,
    { provide: GYM_PROFILE_REPOSITORY, useClass: PrismaGymProfileRepository },
  ],
  exports: [GYM_PROFILE_REPOSITORY],
})
export class GymsModule {}
