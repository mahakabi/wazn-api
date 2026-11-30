import { type Coupon, type CouponKind } from '../../../coupons/domain/coupon';
import { type StoredOfferStatus } from '../../../offers/domain/offer';
import { type StatementLine } from '../../../payouts/domain/statement';
import { type InvoiceLine } from '../business-views';
import { type StaffRole } from '../staff-access';
import { type PortalScope } from './portal-stats-reader';

export interface OfferRow {
  readonly id: string;
  readonly planId: string;
  readonly title: string;
  readonly price: number;
  readonly wasPrice: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly status: StoredOfferStatus;
  readonly createdAt: Date;
}

export interface PlanRow {
  readonly id: string;
  readonly branchId: string;
  readonly months: number;
  readonly price: number;
  readonly renewalPrice: number;
  readonly joiningFee: number;
  readonly freezeDays: number;
  readonly refundDays: number;
  readonly verifiedAt: Date;
  readonly offers: readonly OfferRow[];
}

export interface BranchRow {
  readonly id: string;
  readonly district: string;
  readonly city: string;
  readonly gender: string;
  readonly plans: readonly PlanRow[];
}

export interface PlanTerms {
  readonly price: number;
  readonly renewalPrice: number;
  readonly joiningFee: number;
  readonly freezeDays: number;
  readonly refundDays: number;
}

export interface NewOffer {
  readonly planId: string;
  readonly title: string;
  readonly price: number;
  readonly wasPrice: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

/** Plans, offers and branches of one gym (optionally one branch). */
export interface PortalPricingStore {
  branches(scope: PortalScope): Promise<BranchRow[]>;
  /** null when the plan isn't in scope. */
  plan(scope: PortalScope, planId: string): Promise<PlanRow | null>;
  /** true when the branch is in scope. */
  hasBranch(scope: PortalScope, branchId: string): Promise<boolean>;
  updatePlan(planId: string, terms: PlanTerms, verifiedAt: Date): Promise<void>;
  /** false when the branch already has a plan of that length. */
  createPlan(
    branchId: string,
    months: number,
    terms: PlanTerms,
    verifiedAt: Date,
  ): Promise<string | null>;
  createOffer(offer: NewOffer): Promise<string>;
  offer(scope: PortalScope, offerId: string): Promise<OfferRow | null>;
  deleteOffer(offerId: string): Promise<void>;
  endOffer(offerId: string, at: Date): Promise<void>;
}

export interface NewCoupon {
  readonly gymId: string;
  readonly code: string;
  readonly kind: CouponKind;
  readonly value: number;
  readonly maxRedemptions: number | null;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

export interface CouponWithUsage extends Coupon {
  readonly discountGiven: number;
  readonly bookingCount: number;
  readonly createdAt: Date;
}

export interface PortalCouponStore {
  list(gymId: string): Promise<CouponWithUsage[]>;
  find(gymId: string, couponId: string): Promise<CouponWithUsage | null>;
  /** null when the code is taken in this gym. */
  create(coupon: NewCoupon): Promise<string | null>;
  setActive(couponId: string, active: boolean): Promise<void>;
  delete(couponId: string): Promise<void>;
}

export interface InvoiceRow {
  readonly id: string;
  readonly period: string;
  readonly bookingCount: number;
  readonly sales: string;
  readonly commission: string;
  readonly total: string;
  readonly status: 'DUE' | 'PAID' | 'OVERDUE';
  readonly dueAt: Date;
  readonly paidAt: Date | null;
  readonly paymentRef: string | null;
}

export interface PortalPayoutReader {
  /** Checked-in, not-yet-invoiced bookings confirmed in [from, to). */
  unbilledLines(gymId: string, from: Date, to: Date): Promise<StatementLine[]>;
  invoices(gymId: string): Promise<InvoiceRow[]>;
  invoice(gymId: string, invoiceId: string): Promise<InvoiceRow | null>;
  invoiceLines(invoiceId: string): Promise<InvoiceLine[]>;
}

export interface StaffRow {
  readonly id: string;
  readonly userId: string;
  readonly name: string | null;
  readonly email: string | null;
  readonly role: StaffRole;
  readonly branchId: string | null;
  readonly branchDistrict: string | null;
  readonly createdAt: Date;
}

export interface ExistingUser {
  readonly id: string;
  readonly role: 'MEMBER' | 'GYM_STAFF' | 'ADMIN';
  /** Gyms this user already works at. */
  readonly gymIds: readonly string[];
}

export interface PortalStaffStore {
  list(gymId: string): Promise<StaffRow[]>;
  find(gymId: string, staffId: string): Promise<StaffRow | null>;
  userByEmail(email: string): Promise<ExistingUser | null>;
  /** Creates the staff user if needed, then the staff link. */
  add(input: {
    readonly gymId: string;
    readonly email: string;
    readonly name: string;
    readonly existingUserId: string | null;
    readonly role: StaffRole;
    readonly branchId: string | null;
  }): Promise<string>;
  update(staffId: string, role: StaffRole, branchId: string | null): Promise<void>;
  remove(staffId: string): Promise<void>;
  ownerCount(gymId: string): Promise<number>;
}

export const PORTAL_PRICING_STORE = Symbol('PORTAL_PRICING_STORE');
export const PORTAL_COUPON_STORE = Symbol('PORTAL_COUPON_STORE');
export const PORTAL_PAYOUT_READER = Symbol('PORTAL_PAYOUT_READER');
export const PORTAL_STAFF_STORE = Symbol('PORTAL_STAFF_STORE');
