import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ExpireOverdueBookingsUseCase } from '../application/expire-overdue-bookings.use-case';

/**
 * Business rule #3: unpaid holds and unused paid codes expire (paid ones are refunded).
 * Reads already treat overdue bookings as expired, so this only has to catch up the stored
 * status and issue refunds. Runs every minute because the payment window is short.
 */
@Injectable()
export class BookingExpiryScheduler {
  private readonly logger = new Logger(BookingExpiryScheduler.name);

  constructor(private readonly expireOverdue: ExpireOverdueBookingsUseCase) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async run(): Promise<void> {
    const expired = await this.expireOverdue.execute();
    if (expired > 0) {
      this.logger.log(`Expired ${expired} booking(s)`);
    }
  }
}
