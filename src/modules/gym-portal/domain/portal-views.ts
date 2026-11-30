import { type BookingStatus } from '../../bookings/domain/booking-status';
import { type PostType } from '../../gyms/domain/gym-profile';
import { type PortalPermission, type StaffAccess } from './staff-access';

export interface PortalContext {
  readonly access: StaffAccess;
  readonly permissions: readonly PortalPermission[];
}

export interface DailyPoint {
  /** Riyadh date, YYYY-MM-DD. */
  readonly day: string;
  readonly profileViews: number;
  readonly postViews: number;
  readonly bookings: number;
}

export interface TopPost {
  readonly id: string;
  readonly type: PostType;
  readonly previewUrl: string;
  readonly captionEn: string | null;
  readonly views: number;
}

/** A booking as the portal shows it. Phone is masked (PDPL). */
export interface PortalBooking {
  readonly id: string;
  readonly code: string;
  readonly status: BookingStatus;
  readonly planMonths: number;
  readonly totalAmount: number;
  readonly branchDistrict: string;
  readonly memberFirstName: string | null;
  readonly memberMaskedPhone: string | null;
  readonly createdAt: Date;
  readonly paidAt: Date | null;
  readonly confirmedAt: Date | null;
  readonly expiresAt: Date;
}

/** The portal home: marketing reach → bookings → money, for the last [periodDays]. */
export interface PortalOverview {
  readonly periodDays: number;
  readonly followers: number;
  readonly newFollowers: number;
  readonly profileViews: number;
  readonly postViews: number;
  /** Paid bookings created in the period. */
  readonly bookings: number;
  readonly checkIns: number;
  /** Paid bookings ÷ page views, 0–1; null without views. */
  readonly conversionRate: number | null;
  /** SAR paid in the app for bookings checked in during the period. */
  readonly sales: number;
  /** Wazn's commission on those, as a decimal string (halalas). */
  readonly commission: string;
  /** sales − commission, as a decimal string. */
  readonly payout: string;
  readonly daily: readonly DailyPoint[];
  readonly topPosts: readonly TopPost[];
  readonly recentBookings: readonly PortalBooking[];
}

/** The gym's editable public profile. */
export interface PortalProfile {
  readonly gymId: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly brandColor: string | null;
  readonly logoUrl: string | null;
  readonly coverUrl: string | null;
  readonly bioEn: string | null;
  readonly bioAr: string | null;
  readonly instagram: string | null;
}

export interface ProfileChanges {
  readonly brandColor?: string | null;
  readonly bioEn?: string | null;
  readonly bioAr?: string | null;
  readonly instagram?: string | null;
}
