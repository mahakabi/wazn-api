import { Inject, Injectable } from '@nestjs/common';
import { NotGymStaffError } from '../../bookings/domain/errors/not-gym-staff.error';
import { PortalPermissionDeniedError } from '../domain/errors/portal-permission-denied.error';
import { STAFF_ACCESS_READER, type StaffAccessReader } from '../domain/ports/staff-access-reader';
import { type PortalScope } from '../domain/ports/portal-stats-reader';
import {
  can,
  type PortalPermission,
  primaryAccess,
  type StaffAccess,
} from '../domain/staff-access';

/** Resolves the caller's gym and checks one permission. Every portal use case starts here. */
@Injectable()
export class PortalAccess {
  constructor(@Inject(STAFF_ACCESS_READER) private readonly staff: StaffAccessReader) {}

  async current(userId: string): Promise<StaffAccess> {
    const access = primaryAccess(await this.staff.accessesOf(userId));
    if (access === null) throw new NotGymStaffError();
    return access;
  }

  async require(userId: string, permission: PortalPermission): Promise<StaffAccess> {
    const access = await this.current(userId);
    if (!can(access, permission)) throw new PortalPermissionDeniedError();
    return access;
  }
}

export function scopeOf(access: StaffAccess): PortalScope {
  return { gymId: access.gymId, branchId: access.branchId };
}
