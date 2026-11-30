import {
  isPeriod,
  lastRiyadhDays,
  riyadhDay,
  riyadhDayKey,
  riyadhMonthRange,
  riyadhPeriod,
} from './riyadh-day';

describe('riyadhDay', () => {
  it('rolls over at 21:00 UTC (midnight in Riyadh)', () => {
    expect(riyadhDayKey(new Date('2026-11-18T20:59:59Z'))).toBe('2026-11-18');
    expect(riyadhDayKey(new Date('2026-11-18T21:00:00Z'))).toBe('2026-11-19');
  });

  it('returns midnight UTC of the Riyadh date', () => {
    expect(riyadhDay(new Date('2026-11-18T22:30:00Z')).toISOString()).toBe(
      '2026-11-19T00:00:00.000Z',
    );
  });

  it('lists the last N days, oldest first', () => {
    const days = lastRiyadhDays(new Date('2026-11-19T10:00:00Z'), 3).map((day) =>
      day.toISOString().slice(0, 10),
    );
    expect(days).toEqual(['2026-11-17', '2026-11-18', '2026-11-19']);
  });
});

describe('riyadh months', () => {
  it('maps instants to Riyadh periods and back', () => {
    // 22:00 UTC on Nov 30 is already Dec 1 in Riyadh.
    expect(riyadhPeriod(new Date('2026-11-30T22:00:00Z'))).toBe('2026-12');
    expect(riyadhMonthRange('2026-12')).toEqual({
      start: new Date('2026-11-30T21:00:00Z'),
      end: new Date('2026-12-31T21:00:00Z'),
    });
    expect(isPeriod('2026-13')).toBe(false);
  });
});
