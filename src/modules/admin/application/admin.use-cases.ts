import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { isPeriod, riyadhMonthRange, riyadhPeriod } from '../../../common/domain/riyadh-day';
import { CommissionRate } from '../../bookings/domain/commission-rate';
import { PlanNotFoundError } from '../../bookings/domain/errors/plan-not-found.error';
import { daysSince } from '../../catalog/domain/plan-pricing';
import { GymNotFoundError } from '../../gyms/domain/errors/gym-not-found.error';
import { toHalalas, fromHalalas } from '../../gym-portal/domain/halalas';
import {
  EmailInUseError,
  InvoiceNotFoundError,
  OfferInvalidError,
  OfferNotFoundError,
} from '../../gym-portal/domain/errors/business.errors';
import {
  offerDisplayStatus,
  percentOff,
  type StoredOfferStatus,
  windowsOverlap,
} from '../../offers/domain/offer';
import { payoutDueAt } from '../../payouts/domain/statement';
import { parseAppSettings } from '../../settings/domain/parse-app-settings';
import { SettingKey } from '../../settings/domain/setting-key';
import { SETTINGS_READER, type SettingsReader } from '../../settings/domain/settings-reader';
import {
  type AdminBooking,
  type AdminGym,
  type AdminInvoice,
  type AdminOffer,
  type AdminOverview,
  type AdminPartnerRequest,
  type AdminReport,
  type AdminSettings,
  type AdminStalePlan,
  type GymStatus,
  type InvoiceRunResult,
  type PartnerRequestStatus,
} from '../domain/admin-views';
import {
  InvalidAdminValueError,
  OfferNotPendingError,
  PartnerRequestClosedError,
  PartnerRequestNotFoundError,
  PeriodNotStartedError,
  ReportNotFoundError,
} from '../domain/admin.errors';
import {
  ADMIN_STORE,
  type AdminStore,
  type NewBranch,
  type OfferRecord,
} from '../domain/ports/admin-store';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const OVERVIEW_DAYS = 30;

function staleBefore(now: Date, freshnessDays: number): Date {
  return new Date(now.getTime() - freshnessDays * MS_PER_DAY);
}

function validRate(rate: string, field: string): string {
  try {
    CommissionRate.parse(rate);
    return rate.trim();
  } catch {
    throw new InvalidAdminValueError(field);
  }
}

function toAdminOffer(row: OfferRecord, now: Date): AdminOffer {
  return {
    id: row.id,
    gymId: row.gymId,
    gymNameEn: row.gymNameEn,
    branchDistrict: row.branchDistrict,
    planMonths: row.planMonths,
    planPrice: row.planPrice,
    title: row.title,
    price: row.price,
    wasPrice: row.wasPrice,
    percentOff: percentOff(row.price, row.wasPrice),
    startsAt: row.startsAt,
    endsAt: row.endsAt,
    status: offerDisplayStatus(row.status, row, now),
    source: row.source,
    createdAt: row.createdAt,
  };
}

/** Everything the admin dashboard does. Each method is one admin action. */
@Injectable()
export class AdminService {
  constructor(
    @Inject(ADMIN_STORE) private readonly store: AdminStore,
    @Inject(SETTINGS_READER) private readonly settingsReader: SettingsReader,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async overview(): Promise<AdminOverview> {
    const now = this.clock.now();
    const { priceFreshnessDays } = await this.settingsReader.get();
    const counts = await this.store.overview(
      new Date(now.getTime() - OVERVIEW_DAYS * MS_PER_DAY),
      staleBefore(now, priceFreshnessDays),
    );
    const commission = counts.commissions.reduce((sum, value) => sum + toHalalas(value), 0);
    return {
      gyms: counts.gyms,
      newPartnerRequests: counts.newPartnerRequests,
      offersToReview: counts.offersToReview,
      stalePlans: counts.stalePlans,
      openReports: counts.openReports,
      dueInvoices: counts.dueInvoices,
      bookings: counts.bookings,
      checkIns: counts.checkIns,
      gmv: counts.gmv,
      commission: fromHalalas(commission),
    };
  }

  // Partner requests ------------------------------------------------------------------

  partnerRequests(status: PartnerRequestStatus | null): Promise<AdminPartnerRequest[]> {
    return this.store.partnerRequests(status);
  }

  async setPartnerRequestStatus(id: string, status: 'CONTACTED' | 'REJECTED'): Promise<void> {
    const request = await this.store.partnerRequest(id);
    if (request === null) throw new PartnerRequestNotFoundError();
    if (request.status === 'APPROVED') throw new PartnerRequestClosedError();
    await this.store.setPartnerRequestStatus(id, status);
  }

  /**
   * Approving creates the gym as a PARTNER and an owner account for the given email; the
   * owner signs in to the portal with it and adds prices. Branches are added by Wazn.
   */
  async approvePartnerRequest(
    id: string,
    input: {
      readonly nameEn: string;
      readonly nameAr: string;
      readonly ownerName: string;
      readonly ownerEmail: string;
      readonly commissionRate: string | null;
    },
  ): Promise<{ gymId: string }> {
    const request = await this.store.partnerRequest(id);
    if (request === null) throw new PartnerRequestNotFoundError();
    if (request.status === 'APPROVED' || request.status === 'REJECTED') {
      throw new PartnerRequestClosedError();
    }
    const ownerEmail = input.ownerEmail.trim().toLowerCase();
    if (await this.store.emailTaken(ownerEmail)) throw new EmailInUseError();
    const commissionRate =
      input.commissionRate === null ? null : validRate(input.commissionRate, 'commissionRate');
    const gymId = await this.store.createPartnerGym({
      requestId: id,
      nameEn: input.nameEn.trim(),
      nameAr: input.nameAr.trim(),
      ownerName: input.ownerName.trim(),
      ownerEmail,
      commissionRate,
    });
    return { gymId };
  }

  // Gyms -----------------------------------------------------------------------------

  async gyms(): Promise<AdminGym[]> {
    const { priceFreshnessDays } = await this.settingsReader.get();
    return this.store.gyms(staleBefore(this.clock.now(), priceFreshnessDays));
  }

  async updateGym(
    gymId: string,
    changes: { readonly status?: GymStatus; readonly commissionRate?: string | null },
  ): Promise<void> {
    if (!(await this.store.gymExists(gymId))) throw new GymNotFoundError(gymId);
    const commissionRate =
      changes.commissionRate === undefined || changes.commissionRate === null
        ? changes.commissionRate
        : validRate(changes.commissionRate, 'commissionRate');
    await this.store.updateGym(gymId, { status: changes.status, commissionRate });
  }

  async addBranch(branch: NewBranch): Promise<{ branchId: string }> {
    if (!(await this.store.gymExists(branch.gymId))) throw new GymNotFoundError(branch.gymId);
    return { branchId: await this.store.addBranch(branch) };
  }

  // Price verification ------------------------------------------------------------------

  async stalePlans(): Promise<AdminStalePlan[]> {
    const now = this.clock.now();
    const { priceFreshnessDays } = await this.settingsReader.get();
    const plans = await this.store.stalePlans(staleBefore(now, priceFreshnessDays));
    return plans.map((plan) => ({ ...plan, daysOld: daysSince(plan.verifiedAt, now) }));
  }

  /** Wazn confirmed the price with the gym (call, website): it's fresh again. */
  async verifyPlan(planId: string): Promise<void> {
    if (!(await this.store.verifyPlan(planId, this.clock.now()))) {
      throw new PlanNotFoundError(planId);
    }
  }

  // Offer review -------------------------------------------------------------------------

  async offers(statuses: readonly StoredOfferStatus[]): Promise<AdminOffer[]> {
    const now = this.clock.now();
    return (await this.store.offers(statuses)).map((row) => toAdminOffer(row, now));
  }

  /** Business rule: one live offer per plan at a time, so overlapping windows are refused. */
  async approveOffer(offerId: string, reviewer: string): Promise<AdminOffer> {
    const now = this.clock.now();
    const offer = await this.pendingOffer(offerId);
    if (offer.endsAt.getTime() <= now.getTime()) throw new OfferInvalidError('ALREADY_ENDED');
    if (offer.price >= offer.planPrice) throw new OfferInvalidError('PRICE_NOT_LOWER');
    const others = await this.store.approvedOffersOfPlan(offer.planId);
    if (
      others.some((other) => other.endsAt.getTime() > now.getTime() && windowsOverlap(other, offer))
    ) {
      throw new OfferInvalidError('OVERLAPS_LIVE_OFFER');
    }
    if (!(await this.store.reviewOffer(offerId, 'LIVE', reviewer)))
      throw new OfferNotPendingError();
    return toAdminOffer({ ...offer, status: 'LIVE' }, now);
  }

  async rejectOffer(offerId: string, reviewer: string): Promise<void> {
    await this.pendingOffer(offerId);
    if (!(await this.store.reviewOffer(offerId, 'REJECTED', reviewer))) {
      throw new OfferNotPendingError();
    }
  }

  private async pendingOffer(offerId: string): Promise<OfferRecord> {
    const offer = await this.store.offer(offerId);
    if (offer === null) throw new OfferNotFoundError();
    if (offer.status !== 'PENDING_REVIEW') throw new OfferNotPendingError();
    return offer;
  }

  // Bookings & commissions -------------------------------------------------------------

  bookings(filter: {
    readonly status: string | null;
    readonly gymId: string | null;
  }): Promise<AdminBooking[]> {
    return this.store.bookings({ ...filter, limit: 300 });
  }

  // Payout statements --------------------------------------------------------------------

  async invoices(period: string | null): Promise<AdminInvoice[]> {
    if (period !== null && !isPeriod(period)) throw new InvalidAdminValueError('period');
    const now = this.clock.now();
    return (await this.store.invoices(period)).map((invoice) => ({
      ...invoice,
      status:
        invoice.status === 'DUE' && invoice.dueAt.getTime() < now.getTime()
          ? 'OVERDUE'
          : invoice.status,
    }));
  }

  /**
   * Builds each gym's statement for [period] from check-ins not yet on a statement. Safe to
   * run again (adds late check-ins to DUE statements; PAID ones are closed).
   */
  async runInvoices(period: string): Promise<InvoiceRunResult> {
    if (!isPeriod(period)) throw new InvalidAdminValueError('period');
    const now = this.clock.now();
    if (period > riyadhPeriod(now)) throw new PeriodNotStartedError();
    const { start, end } = riyadhMonthRange(period);
    const unbilled = await this.store.unbilledBookings(start, end);

    const byGym = new Map<string, string[]>();
    for (const booking of unbilled) {
      byGym.set(booking.gymId, [...(byGym.get(booking.gymId) ?? []), booking.bookingId]);
    }
    let created = 0;
    let updated = 0;
    let bookings = 0;
    for (const [gymId, bookingIds] of byGym) {
      const result = await this.store.upsertInvoice({
        gymId,
        period,
        dueAt: payoutDueAt(period),
        bookingIds,
      });
      if (result === 'created') created += 1;
      if (result === 'updated') updated += 1;
      if (result !== 'skipped') bookings += bookingIds.length;
    }
    return { period, created, updated, bookings };
  }

  /** The bank transfer to the gym went out. */
  async markInvoicePaid(invoiceId: string, reference: string): Promise<void> {
    if (!(await this.store.invoiceExists(invoiceId))) throw new InvoiceNotFoundError();
    await this.store.markInvoicePaid(invoiceId, reference.trim(), this.clock.now());
  }

  // Reports ---------------------------------------------------------------------------------

  reports(resolved: boolean): Promise<AdminReport[]> {
    return this.store.reports(resolved);
  }

  async resolveReport(reportId: string): Promise<void> {
    if (!(await this.store.resolveReport(reportId, this.clock.now()))) {
      throw new ReportNotFoundError();
    }
  }

  // Settings --------------------------------------------------------------------------------

  async settings(): Promise<AdminSettings> {
    return parseAppSettings(await this.store.settings());
  }

  async saveSettings(input: Partial<AdminSettings>): Promise<AdminSettings> {
    const values = new Map<string, string>();
    if (input.defaultCommissionRate !== undefined) {
      values.set(
        SettingKey.DefaultCommission,
        validRate(input.defaultCommissionRate, 'defaultCommissionRate'),
      );
    }
    if (input.codeValidityDays !== undefined) {
      values.set(SettingKey.CodeValidityDays, String(input.codeValidityDays));
    }
    if (input.priceFreshnessDays !== undefined) {
      values.set(SettingKey.PriceFreshnessDays, String(input.priceFreshnessDays));
    }
    await this.store.saveSettings(values);
    return this.settings();
  }
}
