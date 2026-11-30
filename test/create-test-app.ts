import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { type App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { EMAIL_SENDER } from '../src/common/domain/email-sender';
import { RecordingEmailSender } from '../src/common/testing/recording-email.sender';
import { PLACE_FINDER } from '../src/common/domain/place-finder';
import { FakePlaceFinder } from '../src/common/testing/fake-place.finder';
import { WEB_SCOUT } from '../src/modules/discovery/domain/ports/web-scout';
import { ScriptedWebScout } from '../src/modules/discovery/testing/scripted-web.scout';
import { OFFER_EXTRACTOR } from '../src/modules/intake/domain/ports/offer-extractor';
import { PAGE_READER } from '../src/modules/intake/domain/ports/page-reader';
import { FixedPageReader } from '../src/modules/intake/testing/fixed-page.reader';
import { ScriptedOfferExtractor } from '../src/modules/intake/testing/scripted-offer.extractor';
import { setupApp } from '../src/setup-app';

export interface TestApp {
  app: INestApplication<App>;
  mailer: RecordingEmailSender;
}

/**
 * Boots the real app (real DB + Redis) with outgoing email captured instead of sent, and the
 * AI extractor, web scout, page fetcher and Google Places scripted (tests never call the internet).
 */
export async function createTestApp(): Promise<TestApp> {
  const mailer = new RecordingEmailSender();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EMAIL_SENDER)
    .useValue(mailer)
    .overrideProvider(OFFER_EXTRACTOR)
    .useValue(new ScriptedOfferExtractor())
    .overrideProvider(PAGE_READER)
    .useValue(new FixedPageReader())
    .overrideProvider(WEB_SCOUT)
    .useValue(new ScriptedWebScout())
    .overrideProvider(PLACE_FINDER)
    .useValue(new FakePlaceFinder())
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  setupApp(app);
  await app.init();
  return { app, mailer };
}
