import { type BookingStatus } from '../../bookings/domain/booking-status';
import { type OfferDisplayStatus } from '../../offers/domain/offer';
import { type StatementTotals } from '../../payouts/domain/statement';

export type GymStatus = 'DRAFT' | 'LISTED' | 'PARTNER';
export type PartnerRequestStatus = 'NEW' | 'CONTACTED' | 'APPROVED' | 'REJECTED';

export interface AdminOverview {
  readonly gyms: { readonly partner: number; readonly listed: number; readonly draft: number };
  readonly newPartnerRequests: number;
  readonly offersToReview: number;
  readonly stalePlans: number;
  readonly openReports: number;
  readonly dueInvoices: number;
  /** Last 30 days. */
  readonly bookings: number;
  readonly checkIns: number;
  /** SAR members paid in the app (bookings paid in the last 30 days). */
  readonly gmv: number;
  /** Wazn's commission on check-ins in the last 30 days, decimal string. */
  readonly commission: string;
}

export interface AdminPartnerRequest {
  readonly id: string;
  readonly gymName: string;
  readonly contactName: string;
  readonly email: string;
  readonly phone: string;
  readonly city: string;
  readonly branchCount: number;
  readonly message: string | null;
  readonly status: PartnerRequestStatus;
  readonly gymId: string | null;
  readonly createdAt: Date;
}

export interface AdminGym {
  readonly id: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly status: GymStatus;
  /** null = default rate. */
  readonly commissionRate: string | null;
  readonly logoUrl: string | null;
  readonly cities: readonly string[];
  readonly branchCount: number;
  readonly planCount: number;
  readonly stalePlans: number;
  readonly staffCount: number;
  readonly followers: number;
  readonly createdAt: Date;
}

export interface AdminStalePlan {
  readonly planId: string;
  readonly gymId: string;
  readonly gymNameEn: string;
  readonly branchDistrict: string;
  readonly city: string;
  readonly months: number;
  readonly price: number;
  readonly verifiedAt: Date;
  readonly daysOld: number;
}

export interface AdminOffer {
  readonly id: string;
  readonly gymId: string;
  readonly gymNameEn: string;
  readonly branchDistrict: string;
  readonly planMonths: number;
  readonly planPrice: number;
  readonly title: string;
  readonly price: number;
  readonly wasPrice: number;
  readonly percentOff: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: OfferDisplayStatus;
  readonly source: string | null;
  readonly createdAt: Date;
}

export interface AdminBooking {
  readonly id: string;
  readonly code: string;
  readonly status: BookingStatus;
  readonly gymNameEn: string;
  readonly branchDistrict: string;
  readonly planMonths: number;
  readonly lockedPrice: number;
  readonly discount: number;
  readonly totalAmount: number;
  readonly commission: string | null;
  readonly paymentMethod: string | null;
  readonly memberEmail: string | null;
  readonly createdAt: Date;
  readonly paidAt: Date | null;
  readonly confirmedAt: Date | null;
  readonly refundedAt: Date | null;
}

export interface AdminInvoice extends StatementTotals {
  readonly id: string;
  readonly gymId: string;
  readonly gymNameEn: string;
  readonly period: string;
  readonly status: 'DUE' | 'PAID' | 'OVERDUE';
  readonly dueAt: Date;
  readonly paidAt: Date | null;
  readonly paymentRef: string | null;
}

export interface InvoiceRunResult {
  readonly period: string;
  readonly created: number;
  readonly updated: number;
  readonly bookings: number;
}

export interface AdminReport {
  readonly id: string;
  readonly type: string;
  readonly details: string;
  readonly gymNameEn: string;
  readonly branchId: string;
  readonly branchDistrict: string;
  readonly reporterEmail: string | null;
  readonly bookingCode: string | null;
  readonly resolved: boolean;
  readonly resolvedAt: Date | null;
  readonly createdAt: Date;
}

export interface AdminSettings {
  readonly defaultCommissionRate: string;
  readonly codeValidityDays: number;
  readonly priceFreshnessDays: number;
}
