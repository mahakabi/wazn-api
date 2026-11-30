import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AppConfigService } from '../../../config/app-config.service';
import { DiscoveryService } from '../application/discovery.service';

/** Every night at 02:00 Riyadh (23:00 UTC), when DISCOVERY_ENABLED and a key are set. */
@Injectable()
export class DiscoveryScheduler {
  private readonly logger = new Logger(DiscoveryScheduler.name);

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly config: AppConfigService,
  ) {}

  @Cron('0 23 * * *', { timeZone: 'UTC' })
  async nightly(): Promise<void> {
    if (!this.config.get('DISCOVERY_ENABLED') || !this.discovery.enabled) return;
    try {
      const { runId } = await this.discovery.start('SCHEDULE');
      this.logger.log(`Nightly discovery started: ${runId}`);
    } catch (error) {
      this.logger.warn(`Nightly discovery not started: ${String(error)}`);
    }
  }
}
