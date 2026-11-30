import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { MEDIA_DIR, MEDIA_URL_PREFIX } from './common/infrastructure/media/media-paths';
import { AppConfigService } from './config/app-config.service';
import { setupApp } from './setup-app';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  setupApp(app);
  // Gym media (covers, reels, photos). After setupApp so CORS headers apply to them too.
  // In production this moves to object storage + CDN; URLs stay the same shape.
  app.useStaticAssets(MEDIA_DIR, {
    prefix: MEDIA_URL_PREFIX,
    maxAge: '7d',
  });

  const port = app.get(AppConfigService).get('PORT');
  await app.listen(port);
  Logger.log(`Wazn API on http://localhost:${port} — docs at /docs`, 'Bootstrap');
}

void bootstrap();
