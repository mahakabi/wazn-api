import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { riyadhMonthRange, riyadhPeriod } from '../../../common/domain/riyadh-day';
import { payoutDueAt, statementTotals } from '../../payouts/domain/statement';
import {
  type PortalInvoice,
  type PortalInvoiceDetail,
  type PortalPayouts,
} from '../domain/business-views';
import { InvoiceNotFoundError } from '../domain/errors/business.errors';
import {
  type InvoiceRow,
  PORTAL_PAYOUT_READER,
  type PortalPayoutReader,
} from '../domain/ports/portal-business-store';
import { PortalAccess } from './portal-access';

export function toPortalInvoice(row: InvoiceRow, now: Date): PortalInvoice {
  return {
    id: row.id,
    period: row.period,
    bookingCount: row.bookingCount,
    sales: row.sales,
    commission: row.commission,
    payout: row.total,
    // DUE past its date reads as OVERDUE (Wazn is late paying the gym).
    status: row.status === 'DUE' && row.dueAt.getTime() < now.getTime() ? 'OVERDUE' : row.status,
    dueAt: row.dueAt,
    paidAt: row.paidAt,
    paymentRef: row.paymentRef,
  };
}

/**
 * Payouts page: this month's running statement (checked-in bookings not yet invoiced),
 * then the monthly statements Wazn issued and whether each was transferred.
 */
@Injectable()
export class GetPayoutsUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PAYOUT_READER) private readonly payouts: PortalPayoutReader,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string): Promise<PortalPayouts> {
    const access = await this.access.require(userId, 'VIEW_PAYOUTS');
    const now = this.clock.now();
    const period = riyadhPeriod(now);
    const { start, end } = riyadhMonthRange(period);
    const lines = await this.payouts.unbilledLines(access.gymId, start, end);
    const invoices = await this.payouts.invoices(access.gymId);
    return {
      current: { period, dueAt: payoutDueAt(period), ...statementTotals(lines) },
      invoices: invoices.map((row) => toPortalInvoice(row, now)),
    };
  }
}

@Injectable()
export class GetInvoiceUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_PAYOUT_READER) private readonly payouts: PortalPayoutReader,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, invoiceId: string): Promise<PortalInvoiceDetail> {
    const access = await this.access.require(userId, 'VIEW_PAYOUTS');
    const row = await this.payouts.invoice(access.gymId, invoiceId);
    if (row === null) throw new InvoiceNotFoundError();
    return {
      ...toPortalInvoice(row, this.clock.now()),
      lines: await this.payouts.invoiceLines(invoiceId),
    };
  }
}
