import { type StoredOfferStatus } from '../../../offers/domain/offer';
import { type StatementLine } from '../../../payouts/domain/statement';
import {
  type AdminBooking,
  type AdminGym,
  type AdminInvoice,
  type AdminPartnerRequest,
  type AdminReport,
  type GymStatus,
  type PartnerRequestStatus,
} from '../admin-views';

export interface OfferRecord {
  readonly id: string;
  readonly planId: string;
  readonly gymId: string;
  readonly gymNameEn: string;
  readonly branchDistrict: string;
  readonly planMonths: number;
  readonly planPrice: number;
  readonly title: string;
  readonly price: number;
  readonly wasPrice: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: StoredOfferStatus;
  readonly source: string | null;
  readonly createdAt: Date;
}

export interface PlanRecord {
  readonly planId: string;
  readonly gymId: string;
  readonly gymNameEn: string;
  readonly branchDistrict: string;
  readonly city: string;
  readonly months: number;
  readonly price: number;
  readonly verifiedAt: Date;
}

export interface OverviewCounts {
  readonly gyms: { readonly partner: number; readonly listed: number; readonly draft: number };
  readonly newPartnerRequests: number;
  readonly offersToReview: number;
  readonly openReports: number;
  readonly dueInvoices: number;
  readonly bookings: number;
  readonly checkIns: number;
  readonly gmv: number;
  readonly commissions: readonly string[];
}

export interface NewPartnerGym {
  readonly requestId: string;
  readonly nameEn: string;
  readonly nameAr: string;
  readonly ownerName: string;
  readonly ownerEmail: string;
  readonly commissionRate: string | null;
}

export interface NewBranch {
  readonly gymId: string;
  readonly district: string;
  readonly city: string;
  readonly gender: 'WOMEN' | 'MEN' | 'MIXED';
  readonly lat: number;
  readonly lng: number;
}

export interface UnbilledBooking extends StatementLine {
  readonly bookingId: string;
  readonly gymId: string;
}

export interface AdminStore {
  overview(since: Date, staleBefore: Date): Promise<OverviewCounts & { stalePlans: number }>;

  partnerRequests(status: PartnerRequestStatus | null): Promise<AdminPartnerRequest[]>;
  partnerRequest(id: string): Promise<AdminPartnerRequest | null>;
  setPartnerRequestStatus(id: string, status: PartnerRequestStatus): Promise<void>;
  emailTaken(email: string): Promise<boolean>;
  /** Gym (PARTNER) + owner account + OWNER staff link; the request becomes APPROVED. */
  createPartnerGym(input: NewPartnerGym): Promise<string>;

  gyms(staleBefore: Date): Promise<AdminGym[]>;
  gymExists(gymId: string): Promise<boolean>;
  updateGym(
    gymId: string,
    changes: { readonly status?: GymStatus; readonly commissionRate?: string | null },
  ): Promise<void>;
  addBranch(branch: NewBranch): Promise<string>;

  stalePlans(staleBefore: Date): Promise<PlanRecord[]>;
  verifyPlan(planId: string, at: Date): Promise<boolean>;

  offers(statuses: readonly StoredOfferStatus[]): Promise<OfferRecord[]>;
  offer(offerId: string): Promise<OfferRecord | null>;
  /** Approved offers on the plan (LIVE/SCHEDULED), for the one-live-offer rule. */
  approvedOffersOfPlan(planId: string): Promise<OfferRecord[]>;
  reviewOffer(offerId: string, status: 'LIVE' | 'REJECTED', reviewer: string): Promise<boolean>;

  bookings(filter: {
    readonly status: string | null;
    readonly gymId: string | null;
    readonly limit: number;
  }): Promise<AdminBooking[]>;

  /** Stored rows: status DUE/PAID as saved (OVERDUE is derived). */
  invoices(period: string | null): Promise<AdminInvoice[]>;
  invoiceExists(invoiceId: string): Promise<boolean>;
  unbilledBookings(from: Date, to: Date): Promise<UnbilledBooking[]>;
  /**
   * Attaches [bookingIds] to the gym's invoice for [period] (creating it if missing) and
   * recomputes its totals from all its bookings. A PAID invoice is never touched.
   */
  upsertInvoice(input: {
    readonly gymId: string;
    readonly period: string;
    readonly dueAt: Date;
    readonly bookingIds: readonly string[];
  }): Promise<'created' | 'updated' | 'skipped'>;
  markInvoicePaid(invoiceId: string, reference: string, at: Date): Promise<boolean>;

  reports(resolved: boolean): Promise<AdminReport[]>;
  resolveReport(reportId: string, at: Date): Promise<boolean>;

  settings(): Promise<ReadonlyMap<string, string>>;
  saveSettings(values: ReadonlyMap<string, string>): Promise<void>;
}

export const ADMIN_STORE = Symbol('ADMIN_STORE');
