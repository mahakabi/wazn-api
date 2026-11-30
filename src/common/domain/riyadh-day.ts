/** Riyadh is UTC+3 all year (no DST), so a fixed offset is exact. */
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * The Riyadh calendar day containing [instant], as midnight UTC of that date — the shape
 * Postgres `DATE` columns round-trip through Prisma.
 */
export function riyadhDay(instant: Date): Date {
  const local = new Date(instant.getTime() + RIYADH_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
}

/** `YYYY-MM-DD` of the Riyadh day. */
export function riyadhDayKey(instant: Date): string {
  return riyadhDay(instant).toISOString().slice(0, 10);
}

/** The last [count] Riyadh days ending today, oldest first. */
export function lastRiyadhDays(now: Date, count: number): Date[] {
  const today = riyadhDay(now).getTime();
  return Array.from(
    { length: count },
    (_, index) => new Date(today - (count - 1 - index) * MS_PER_DAY),
  );
}

const PERIOD_SHAPE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** `YYYY-MM` of the Riyadh month containing [instant]. */
export function riyadhPeriod(instant: Date): string {
  return riyadhDayKey(instant).slice(0, 7);
}

export function isPeriod(value: string): boolean {
  return PERIOD_SHAPE.test(value);
}

/** The instants [start, end) of a Riyadh calendar month, e.g. `2026-11`. */
export function riyadhMonthRange(period: string): { readonly start: Date; readonly end: Date } {
  const match = PERIOD_SHAPE.exec(period);
  if (match === null) throw new Error(`Not a period: ${period}`);
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  return {
    start: new Date(Date.UTC(year, month, 1) - RIYADH_OFFSET_MS),
    end: new Date(Date.UTC(year, month + 1, 1) - RIYADH_OFFSET_MS),
  };
}
