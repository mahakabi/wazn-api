import { Module } from '@nestjs/common';
import { DiscoveryService } from './application/discovery.service';
import { DISCOVERY_STORE } from './domain/ports/discovery-store';
import { WEB_SCOUT } from './domain/ports/web-scout';
import { AnthropicWebScout } from './infrastructure/anthropic-web.scout';
import { DiscoveryScheduler } from './infrastructure/discovery.scheduler';
import { PrismaDiscoveryStore } from './infrastructure/prisma-discovery.store';
import { DiscoveryController } from './presentation/discovery.controller';

@Module({
  controllers: [DiscoveryController],
  providers: [
    DiscoveryService,
    DiscoveryScheduler,
    { provide: DISCOVERY_STORE, useClass: PrismaDiscoveryStore },
    { provide: WEB_SCOUT, useClass: AnthropicWebScout },
  ],
})
export class DiscoveryModule {}
