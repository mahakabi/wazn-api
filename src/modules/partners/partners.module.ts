import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { SubmitPartnerRequestUseCase } from './application/submit-partner-request.use-case';
import { PARTNER_REQUEST_REPOSITORY } from './domain/partner-request';
import { PrismaPartnerRequestRepository } from './infrastructure/prisma-partner-request.repository';
import { PartnerRequestsController } from './presentation/partner-requests.controller';

/** A public form, so it's tightly rate-limited per client. */
const FORM_THROTTLE = { ttl: 10 * 60_000, limit: 5 };

@Module({
  imports: [ThrottlerModule.forRoot([FORM_THROTTLE])],
  controllers: [PartnerRequestsController],
  providers: [
    SubmitPartnerRequestUseCase,
    { provide: PARTNER_REQUEST_REPOSITORY, useClass: PrismaPartnerRequestRepository },
  ],
})
export class PartnersModule {}
