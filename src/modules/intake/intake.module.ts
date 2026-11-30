import { Module } from '@nestjs/common';
import { IntakeService } from './application/intake.use-cases';
import { INTAKE_STORE } from './domain/ports/intake-store';
import { OFFER_EXTRACTOR } from './domain/ports/offer-extractor';
import { PAGE_READER } from './domain/ports/page-reader';
import { AnthropicOfferExtractor } from './infrastructure/anthropic-offer.extractor';
import { HttpPageReader } from './infrastructure/http-page.reader';
import { PrismaIntakeStore } from './infrastructure/prisma-intake.store';
import { IntakeController } from './presentation/intake.controller';

@Module({
  controllers: [IntakeController],
  providers: [
    IntakeService,
    { provide: INTAKE_STORE, useClass: PrismaIntakeStore },
    { provide: OFFER_EXTRACTOR, useClass: AnthropicOfferExtractor },
    { provide: PAGE_READER, useClass: HttpPageReader },
  ],
})
export class IntakeModule {}
