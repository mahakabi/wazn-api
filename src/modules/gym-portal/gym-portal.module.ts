import { Module } from '@nestjs/common';
import { PortalAccess } from './application/portal-access';
import {
  GetOverviewUseCase,
  GetPortalContextUseCase,
  ListPortalBookingsUseCase,
} from './application/portal.use-cases';
import {
  CreatePostUseCase,
  DeletePostUseCase,
  GetPortalProfileUseCase,
  ListPortalPostsUseCase,
  UpdatePortalProfileUseCase,
  UploadProfileImageUseCase,
} from './application/profile.use-cases';
import { MEDIA_STORAGE } from './domain/ports/media-storage';
import { PORTAL_PROFILE_STORE } from './domain/ports/portal-profile-store';
import { PORTAL_STATS_READER } from './domain/ports/portal-stats-reader';
import { STAFF_ACCESS_READER } from './domain/ports/staff-access-reader';
import { LocalMediaStorage } from './infrastructure/local-media.storage';
import { PrismaPortalProfileStore } from './infrastructure/prisma-portal-profile.store';
import { PrismaPortalStatsReader } from './infrastructure/prisma-portal-stats.reader';
import { PrismaStaffAccessReader } from './infrastructure/prisma-staff-access.reader';
import { PortalController } from './presentation/portal.controller';
import { PortalBusinessController } from './presentation/portal-business.controller';
import {
  CreateCouponUseCase,
  DeleteCouponUseCase,
  ListCouponsUseCase,
  SetCouponActiveUseCase,
} from './application/coupons.use-cases';
import { GetInvoiceUseCase, GetPayoutsUseCase } from './application/payouts.use-cases';
import {
  CreatePlanUseCase,
  ListPricingUseCase,
  SubmitOfferUseCase,
  UpdatePlanUseCase,
  WithdrawOfferUseCase,
} from './application/pricing.use-cases';
import {
  InviteStaffUseCase,
  ListStaffUseCase,
  RemoveStaffUseCase,
  UpdateStaffUseCase,
} from './application/staff.use-cases';
import {
  PORTAL_COUPON_STORE,
  PORTAL_PAYOUT_READER,
  PORTAL_PRICING_STORE,
  PORTAL_STAFF_STORE,
} from './domain/ports/portal-business-store';
import {
  PrismaPortalCouponStore,
  PrismaPortalPayoutReader,
  PrismaPortalPricingStore,
  PrismaPortalStaffStore,
} from './infrastructure/prisma-portal-business.stores';

@Module({
  controllers: [PortalController, PortalBusinessController],
  providers: [
    PortalAccess,
    GetPortalContextUseCase,
    GetOverviewUseCase,
    ListPortalBookingsUseCase,
    GetPortalProfileUseCase,
    UpdatePortalProfileUseCase,
    UploadProfileImageUseCase,
    ListPortalPostsUseCase,
    CreatePostUseCase,
    DeletePostUseCase,
    ListPricingUseCase,
    UpdatePlanUseCase,
    CreatePlanUseCase,
    SubmitOfferUseCase,
    WithdrawOfferUseCase,
    ListCouponsUseCase,
    CreateCouponUseCase,
    SetCouponActiveUseCase,
    DeleteCouponUseCase,
    GetPayoutsUseCase,
    GetInvoiceUseCase,
    ListStaffUseCase,
    InviteStaffUseCase,
    UpdateStaffUseCase,
    RemoveStaffUseCase,
    { provide: PORTAL_PRICING_STORE, useClass: PrismaPortalPricingStore },
    { provide: PORTAL_COUPON_STORE, useClass: PrismaPortalCouponStore },
    { provide: PORTAL_PAYOUT_READER, useClass: PrismaPortalPayoutReader },
    { provide: PORTAL_STAFF_STORE, useClass: PrismaPortalStaffStore },
    { provide: STAFF_ACCESS_READER, useClass: PrismaStaffAccessReader },
    { provide: PORTAL_STATS_READER, useClass: PrismaPortalStatsReader },
    { provide: PORTAL_PROFILE_STORE, useClass: PrismaPortalProfileStore },
    // Swap for S3-compatible storage in production behind the same port.
    { provide: MEDIA_STORAGE, useClass: LocalMediaStorage },
  ],
  exports: [PortalAccess],
})
export class GymPortalModule {}
