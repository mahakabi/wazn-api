export type StaffRole = 'OWNER' | 'BRANCH_MANAGER' | 'FRONT_DESK';

export const STAFF_ROLES: readonly StaffRole[] = ['OWNER', 'BRANCH_MANAGER', 'FRONT_DESK'];

/** What a staff member can do in the portal (the permission matrix in the product spec). */
export type PortalPermission =
  | 'VIEW_OVERVIEW'
  | 'VIEW_BOOKINGS'
  | 'MANAGE_PROFILE'
  | 'MANAGE_POSTS'
  | 'CHECK_IN'
  | 'MANAGE_PRICING'
  | 'MANAGE_COUPONS'
  | 'VIEW_PAYOUTS'
  | 'MANAGE_STAFF';

const PERMISSIONS: Readonly<Record<StaffRole, readonly PortalPermission[]>> = {
  OWNER: [
    'VIEW_OVERVIEW',
    'VIEW_BOOKINGS',
    'MANAGE_PROFILE',
    'MANAGE_POSTS',
    'CHECK_IN',
    'MANAGE_PRICING',
    'MANAGE_COUPONS',
    'VIEW_PAYOUTS',
    'MANAGE_STAFF',
  ],
  BRANCH_MANAGER: ['VIEW_OVERVIEW', 'VIEW_BOOKINGS', 'MANAGE_POSTS', 'CHECK_IN', 'MANAGE_PRICING'],
  FRONT_DESK: ['CHECK_IN'],
};

/** A staff member's link to a gym, optionally limited to one branch. */
export interface StaffAccess {
  readonly staffId: string;
  readonly role: StaffRole;
  readonly gymId: string;
  readonly gymNameEn: string;
  readonly gymNameAr: string;
  /** null = every branch. */
  readonly branchId: string | null;
  readonly branchDistrict: string | null;
}

export function permissionsOf(role: StaffRole): readonly PortalPermission[] {
  return PERMISSIONS[role];
}

export function can(access: StaffAccess, permission: PortalPermission): boolean {
  return PERMISSIONS[access.role].includes(permission);
}

const RANK: Readonly<Record<StaffRole, number>> = { OWNER: 0, BRANCH_MANAGER: 1, FRONT_DESK: 2 };

/** The portal works on one gym at a time: the one where the user has the widest role. */
export function primaryAccess(accesses: readonly StaffAccess[]): StaffAccess | null {
  return [...accesses].sort((a, b) => RANK[a.role] - RANK[b.role])[0] ?? null;
}
