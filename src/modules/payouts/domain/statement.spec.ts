import { payoutDueAt, statementTotals } from './statement';

describe('payout statements', () => {
  it('totals sales, commission and net payout exactly', () => {
    expect(
      statementTotals([
        { paid: 749, commission: '59.90' },
        { paid: 450, commission: '30.05' },
      ]),
    ).toEqual({ bookingCount: 2, sales: '1199.00', commission: '89.95', payout: '1109.05' });
    expect(statementTotals([])).toEqual({
      bookingCount: 0,
      sales: '0.00',
      commission: '0.00',
      payout: '0.00',
    });
  });

  it('is due on the 10th of the next month', () => {
    expect(payoutDueAt('2026-11').toISOString()).toBe('2026-12-10T06:00:00.000Z');
    expect(payoutDueAt('2026-12').toISOString()).toBe('2027-01-10T06:00:00.000Z');
  });
});
