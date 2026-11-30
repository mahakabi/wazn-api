import { type CouponKind, type CouponStatus } from '../../coupons/domain/coupon';
import { type OfferDisplayStatus } from '../../offers/domain/offer';
import { type StatementTotals } from '../../payouts/domain/statement';
import { type StaffRole } from './staff-access';

export interface PortalOffer {
  readonly id: string;
  readonly planId: string;
  readonly title: string;
  readonly price: number;
  readonly wasPrice: number;
  readonly percentOff: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: OfferDisplayStatus;
  readonly createdAt: Date;
}

export interface PortalPlan {
  readonly id: string;
  readonly months: number;
  readonly price: number;
  readonly renewalPrice: number;
  readonly joiningFee: number;
  readonly freezeDays: number;
  readonly refundDays: number;
  readonly verifiedAt: Date;
  /** Older than the freshness window: members see a warning until it is confirmed. */
  readonly stale: boolean;
  readonly offers: readonly PortalOffer[];
}

export interface PortalBranchPricing {
  readonly branchId: string;
  readonly district: string;
  readonly city: string;
  readonly gender: string;
  readonly plans: readonly PortalPlan[];
}

export interface PortalCoupon {
  readonly id: string;
  readonly code: string;
  readonly kind: CouponKind;
  readonly value: number;
  readonly maxRedemptions: number | null;
  readonly redemptions: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly active: boolean;
  readonly status: CouponStatus;
  /** SAR given away on paid bookings that used it. */
  readonly discountGiven: number;
  readonly createdAt: Date;
}

export interface PortalInvoice extends StatementTotals {
  readonly id: string;
  readonly period: string;
  readonly status: 'DUE' | 'PAID' | 'OVERDUE';
  readonly dueAt: Date;
  readonly paidAt: Date | null;
  readonly paymentRef: string | null;
}

/** Bookings checked in this month that are not on an invoice yet. */
export interface RunningStatement extends StatementTotals {
  readonly period: string;
  readonly dueAt: Date;
}

export interface PortalPayouts {
  readonly current: RunningStatement;
  readonly invoices: readonly PortalInvoice[];
}

export interface InvoiceLine {
  readonly bookingId: string;
  readonly code: string;
  readonly branchDistrict: string;
  readonly planMonths: number;
  readonly confirmedAt: Date;
  readonly paid: number;
  readonly discount: number;
  readonly commission: string;
}

export interface PortalInvoiceDetail extends PortalInvoice {
  readonly lines: readonly InvoiceLine[];
}

export interface PortalStaffMember {
  readonly id: string;
  readonly userId: string;
  readonly name: string | null;
  readonly email: string | null;
  readonly role: StaffRole;
  readonly branchId: string | null;
  readonly branchDistrict: string | null;
  readonly createdAt: Date;
  readonly isYou: boolean;
}
