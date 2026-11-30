import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { PhoneNumber } from '../../../common/domain/phone-number';
import { lastRiyadhDays, riyadhDayKey } from '../../../common/domain/riyadh-day';
import { type BookingStatus, effectiveStatus } from '../../bookings/domain/booking-status';
import { fromHalalas, toHalalas } from '../domain/halalas';
import {
  type DailyPoint,
  type PortalBooking,
  type PortalContext,
  type PortalOverview,
} from '../domain/portal-views';
import {
  type BookingFact,
  PORTAL_STATS_READER,
  type PortalBookingRecord,
  type PortalStatsReader,
} from '../domain/ports/portal-stats-reader';
import { permissionsOf } from '../domain/staff-access';
import { PortalAccess, scopeOf } from './portal-access';

export const OVERVIEW_DAYS = 30;
export const TOP_POSTS = 3;
export const RECENT_BOOKINGS = 8;
export const MAX_BOOKINGS = 200;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function toPortalBooking(record: PortalBookingRecord, now: Date): PortalBooking {
  let masked: string | null = null;
  if (record.memberPhone !== null) {
    try {
      masked = PhoneNumber.parse(record.memberPhone).masked;
    } catch {
      masked = null;
    }
  }
  return {
    id: record.id,
    code: record.code,
    status: effectiveStatus(record, now),
    planMonths: record.planMonths,
    totalAmount: record.totalAmount,
    branchDistrict: record.branchDistrict,
    memberFirstName: record.memberFirstName,
    memberMaskedPhone: masked,
    createdAt: record.createdAt,
    paidAt: record.paidAt,
    confirmedAt: record.confirmedAt,
    expiresAt: record.expiresAt,
  };
}

/** Who the caller is in the portal and what they may do. */
@Injectable()
export class GetPortalContextUseCase {
  constructor(private readonly access: PortalAccess) {}

  async execute(userId: string): Promise<PortalContext> {
    const access = await this.access.current(userId);
    return { access, permissions: permissionsOf(access.role) };
  }
}

/**
 * Marketing reach → bookings → money for the last 30 days. Reach (views, followers) is
 * gym-wide; bookings and money follow the caller's branch scope.
 */
@Injectable()
export class GetOverviewUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_STATS_READER) private readonly stats: PortalStatsReader,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string): Promise<PortalOverview> {
    const access = await this.access.require(userId, 'VIEW_OVERVIEW');
    const now = this.clock.now();
    const days = lastRiyadhDays(now, OVERVIEW_DAYS);
    const since = days[0] ?? now;
    const sinceInstant = new Date(now.getTime() - OVERVIEW_DAYS * MS_PER_DAY);
    const scope = scopeOf(access);

    const [followers, newFollowers, counters, facts, topPosts, recent] = await Promise.all([
      this.stats.followerCount(access.gymId),
      this.stats.followersSince(access.gymId, sinceInstant),
      this.stats.dailyCounters(access.gymId, since),
      this.stats.bookingFacts(scope, sinceInstant),
      this.stats.topPosts(access.gymId, TOP_POSTS),
      this.stats.bookings(scope, { statuses: null, limit: RECENT_BOOKINGS }),
    ]);

    const daily = buildDaily(days, counters, facts);
    const paidInPeriod = facts.filter((fact) => fact.paidAt >= sinceInstant);
    const checkedIn = facts.filter(
      (fact) => fact.confirmedAt !== null && fact.confirmedAt >= sinceInstant,
    );
    const profileViews = sum(daily.map((point) => point.profileViews));
    const salesHalalas = sum(checkedIn.map((fact) => fact.totalAmount * 100));
    const commissionHalalas = sum(checkedIn.map((fact) => toHalalas(fact.commission ?? '0')));

    return {
      periodDays: OVERVIEW_DAYS,
      followers,
      newFollowers,
      profileViews,
      postViews: sum(daily.map((point) => point.postViews)),
      bookings: paidInPeriod.length,
      checkIns: checkedIn.length,
      conversionRate: profileViews === 0 ? null : paidInPeriod.length / profileViews,
      sales: salesHalalas / 100,
      commission: fromHalalas(commissionHalalas),
      payout: fromHalalas(salesHalalas - commissionHalalas),
      daily,
      topPosts,
      recentBookings: recent.map((record) => toPortalBooking(record, now)),
    };
  }
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function buildDaily(
  days: readonly Date[],
  counters: readonly { day: Date; profileViews: number; postViews: number }[],
  facts: readonly BookingFact[],
): DailyPoint[] {
  const byDay = new Map(counters.map((counter) => [riyadhDayKey(counter.day), counter]));
  const bookingsByDay = new Map<string, number>();
  for (const fact of facts) {
    const key = riyadhDayKey(fact.paidAt);
    bookingsByDay.set(key, (bookingsByDay.get(key) ?? 0) + 1);
  }
  return days.map((day) => {
    // `day` is midnight UTC of the Riyadh date; its ISO date is the key.
    const key = day.toISOString().slice(0, 10);
    const counter = byDay.get(key);
    return {
      day: key,
      profileViews: counter?.profileViews ?? 0,
      postViews: counter?.postViews ?? 0,
      bookings: bookingsByDay.get(key) ?? 0,
    };
  });
}

/** Bookings for the caller's scope, newest first, optionally by status. */
@Injectable()
export class ListPortalBookingsUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_STATS_READER) private readonly stats: PortalStatsReader,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(userId: string, status: BookingStatus | null): Promise<PortalBooking[]> {
    const access = await this.access.require(userId, 'VIEW_BOOKINGS');
    const now = this.clock.now();
    // Overdue paid codes are still stored as ISSUED until the expiry job runs.
    const statuses: BookingStatus[] | null =
      status === null ? null : status === 'EXPIRED' ? ['EXPIRED', 'ISSUED'] : [status];
    const records = await this.stats.bookings(scopeOf(access), {
      statuses,
      limit: MAX_BOOKINGS,
    });
    return records
      .map((record) => toPortalBooking(record, now))
      .filter((booking) => status === null || booking.status === status);
  }
}
