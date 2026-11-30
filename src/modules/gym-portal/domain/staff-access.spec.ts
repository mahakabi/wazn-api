import { can, primaryAccess, type StaffAccess } from './staff-access';

const access = (role: StaffAccess['role'], gymId = 'g1'): StaffAccess => ({
  staffId: `${role}-${gymId}`,
  role,
  gymId,
  gymNameEn: 'Gym',
  gymNameAr: 'نادي',
  branchId: role === 'OWNER' ? null : 'b1',
  branchDistrict: role === 'OWNER' ? null : 'Al Malqa',
});

describe('portal permissions', () => {
  it('follows the permission matrix', () => {
    expect(can(access('OWNER'), 'MANAGE_PROFILE')).toBe(true);
    expect(can(access('BRANCH_MANAGER'), 'MANAGE_PROFILE')).toBe(false);
    expect(can(access('BRANCH_MANAGER'), 'MANAGE_POSTS')).toBe(true);
    expect(can(access('FRONT_DESK'), 'VIEW_OVERVIEW')).toBe(false);
    expect(can(access('FRONT_DESK'), 'CHECK_IN')).toBe(true);
  });

  it('picks the widest role', () => {
    expect(primaryAccess([access('FRONT_DESK', 'g2'), access('OWNER')])?.gymId).toBe('g1');
    expect(primaryAccess([])).toBeNull();
  });
});
