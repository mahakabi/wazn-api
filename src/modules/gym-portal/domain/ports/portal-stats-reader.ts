import { type BookingStatus } from '../../../bookings/domain/booking-status';
import { type TopPost } from '../portal-views';

/** Where a staff member's view is limited to: the gym, and one branch for branch roles. */
export interface PortalScope {
  readonly gymId: string;
  readonly branchId: string | null;
}

export interface DailyCounter {
  readonly day: Date;
  readonly profileViews: number;
  readonly postViews: number;
}

/** The money and timing facts of one paid booking. */
export interface BookingFact {
  readonly status: BookingStatus;
  readonly paidAt: Date;
  readonly confirmedAt: Date | null;
  readonly totalAmount: number;
  /** Decimal string, set once checked in. */
  readonly commission: string | null;
}

/** A booking row before masking and status derivation. */
export interface PortalBookingRecord {
  readonly id: string;
  readonly code: string;
  readonly status: BookingStatus;
  readonly planMonths: number;
  readonly totalAmount: number;
  readonly branchDistrict: string;
  readonly memberFirstName: string | null;
  readonly memberPhone: string | null;
  readonly createdAt: Date;
  readonly paidAt: Date | null;
  readonly confirmedAt: Date | null;
  readonly expiresAt: Date;
}

export interface PortalStatsReader {
  followerCount(gymId: string): Promise<number>;
  followersSince(gymId: string, since: Date): Promise<number>;
  /** Days without a row had no views. */
  dailyCounters(gymId: string, fromDay: Date): Promise<DailyCounter[]>;
  /** Paid bookings paid or checked in on/after [since]. */
  bookingFacts(scope: PortalScope, since: Date): Promise<BookingFact[]>;
  topPosts(gymId: string, limit: number): Promise<TopPost[]>;
  /** Newest first; unpaid holds are excluded. */
  bookings(
    scope: PortalScope,
    filter: { readonly statuses: readonly BookingStatus[] | null; readonly limit: number },
  ): Promise<PortalBookingRecord[]>;
}

export const PORTAL_STATS_READER = Symbol('PORTAL_STATS_READER');
