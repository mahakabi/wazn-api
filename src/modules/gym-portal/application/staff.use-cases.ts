import { Inject, Injectable } from '@nestjs/common';
import { BranchNotFoundError } from '../../catalog/domain/errors/branch-not-found.error';
import { EMAIL_SENDER, type EmailSender } from '../../../common/domain/email-sender';
import { type PortalStaffMember } from '../domain/business-views';
import {
  EmailInUseError,
  StaffChangeNotAllowedError,
  StaffExistsError,
  StaffNotFoundError,
} from '../domain/errors/business.errors';
import {
  PORTAL_PRICING_STORE,
  PORTAL_STAFF_STORE,
  type PortalPricingStore,
  type PortalStaffStore,
  type StaffRow,
} from '../domain/ports/portal-business-store';
import { type StaffAccess, type StaffRole } from '../domain/staff-access';
import { PortalAccess, scopeOf } from './portal-access';

const ROLE_LABEL: Readonly<Record<StaffRole, string>> = {
  OWNER: 'owner',
  BRANCH_MANAGER: 'branch manager',
  FRONT_DESK: 'front desk',
};

function toMember(row: StaffRow, me: StaffAccess): PortalStaffMember {
  return { ...row, isYou: row.id === me.staffId };
}

export interface StaffInput {
  readonly role: StaffRole;
  /** null = every branch (owners always cover every branch). */
  readonly branchId: string | null;
}

@Injectable()
export class ListStaffUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_STAFF_STORE) private readonly store: PortalStaffStore,
  ) {}

  async execute(userId: string): Promise<PortalStaffMember[]> {
    const me = await this.access.require(userId, 'MANAGE_STAFF');
    return (await this.store.list(me.gymId)).map((row) => toMember(row, me));
  }
}

/** Shared checks for role/branch. Owners always see every branch. */
async function normalizedPlacement(
  pricing: PortalPricingStore,
  me: StaffAccess,
  input: StaffInput,
): Promise<StaffInput> {
  if (input.role === 'OWNER') return { role: 'OWNER', branchId: null };
  if (input.branchId !== null && !(await pricing.hasBranch(scopeOf(me), input.branchId))) {
    throw new BranchNotFoundError(input.branchId);
  }
  return input;
}

/**
 * The owner adds a teammate by email. They sign in to the portal with that email
 * (one-time code). Member accounts can't be reused as staff accounts.
 */
@Injectable()
export class InviteStaffUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_STAFF_STORE) private readonly store: PortalStaffStore,
    @Inject(PORTAL_PRICING_STORE) private readonly pricing: PortalPricingStore,
    @Inject(EMAIL_SENDER) private readonly mailer: EmailSender,
  ) {}

  async execute(
    userId: string,
    input: StaffInput & { readonly email: string; readonly name: string },
  ): Promise<PortalStaffMember> {
    const me = await this.access.require(userId, 'MANAGE_STAFF');
    const email = input.email.trim().toLowerCase();
    const placement = await normalizedPlacement(this.pricing, me, input);

    const existing = await this.store.userByEmail(email);
    if (existing !== null) {
      if (existing.gymIds.includes(me.gymId)) throw new StaffExistsError();
      // Keep roles separate: a member's or another gym's account is never repurposed.
      throw new EmailInUseError();
    }

    const staffId = await this.store.add({
      gymId: me.gymId,
      email,
      name: input.name.trim(),
      existingUserId: null,
      ...placement,
    });
    await this.mailer.send({
      to: email,
      subject: `You've been added to ${me.gymNameEn} on Wazn`,
      text: `${input.name.trim()}, you were added to ${me.gymNameEn} as ${ROLE_LABEL[placement.role]}. Sign in to the Wazn gym portal with this email address.`,
      html: `<p>${input.name.trim()},</p><p>You were added to <b>${me.gymNameEn}</b> as ${ROLE_LABEL[placement.role]}.</p><p>Sign in to the Wazn gym portal with this email address — we'll send you a one-time code.</p>`,
    });
    const row = await this.store.find(me.gymId, staffId);
    if (row === null) throw new StaffNotFoundError();
    return toMember(row, me);
  }
}

@Injectable()
export class UpdateStaffUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_STAFF_STORE) private readonly store: PortalStaffStore,
    @Inject(PORTAL_PRICING_STORE) private readonly pricing: PortalPricingStore,
  ) {}

  async execute(userId: string, staffId: string, input: StaffInput): Promise<void> {
    const me = await this.access.require(userId, 'MANAGE_STAFF');
    const row = await this.store.find(me.gymId, staffId);
    if (row === null) throw new StaffNotFoundError();
    if (row.id === me.staffId) throw new StaffChangeNotAllowedError('SELF');
    const placement = await normalizedPlacement(this.pricing, me, input);
    if (
      row.role === 'OWNER' &&
      placement.role !== 'OWNER' &&
      (await this.store.ownerCount(me.gymId)) <= 1
    ) {
      throw new StaffChangeNotAllowedError('LAST_OWNER');
    }
    await this.store.update(staffId, placement.role, placement.branchId);
  }
}

@Injectable()
export class RemoveStaffUseCase {
  constructor(
    private readonly access: PortalAccess,
    @Inject(PORTAL_STAFF_STORE) private readonly store: PortalStaffStore,
  ) {}

  async execute(userId: string, staffId: string): Promise<void> {
    const me = await this.access.require(userId, 'MANAGE_STAFF');
    const row = await this.store.find(me.gymId, staffId);
    if (row === null) throw new StaffNotFoundError();
    if (row.id === me.staffId) throw new StaffChangeNotAllowedError('SELF');
    if (row.role === 'OWNER' && (await this.store.ownerCount(me.gymId)) <= 1) {
      throw new StaffChangeNotAllowedError('LAST_OWNER');
    }
    await this.store.remove(staffId);
  }
}
