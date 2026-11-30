import { fromHalalas, toHalalas } from '../../gym-portal/domain/halalas';

const HALALAS_PER_SAR = 100;
/** Payouts are due on this day of the following month. */
export const PAYOUT_DAY = 10;

/** One checked-in booking on a statement. */
export interface StatementLine {
  /** What the member paid: price − coupon + joining fee, whole SAR. */
  readonly paid: number;
  /** Wazn's commission, decimal SAR string. */
  readonly commission: string;
}

/** Sales, Wazn's commission and the net payout to the gym. Money as decimal strings. */
export interface StatementTotals {
  readonly bookingCount: number;
  readonly sales: string;
  readonly commission: string;
  readonly payout: string;
}

export function statementTotals(lines: readonly StatementLine[]): StatementTotals {
  const sales = lines.reduce((sum, line) => sum + line.paid * HALALAS_PER_SAR, 0);
  const commission = lines.reduce((sum, line) => sum + toHalalas(line.commission), 0);
  return {
    bookingCount: lines.length,
    sales: fromHalalas(sales),
    commission: fromHalalas(commission),
    payout: fromHalalas(sales - commission),
  };
}

/** `2026-11` → the 10th of December 2026, 09:00 Riyadh. */
export function payoutDueAt(period: string): Date {
  const [year, month] = period.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month, PAYOUT_DAY, 6));
}
