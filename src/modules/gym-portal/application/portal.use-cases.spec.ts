import { FixedClock } from '../../../common/testing/fixed-clock';
import { NotGymStaffError } from '../../bookings/domain/errors/not-gym-staff.error';
import { PortalPermissionDeniedError } from '../domain/errors/portal-permission-denied.error';
import { PortalAccess } from './portal-access';
import {
  GetOverviewUseCase,
  GetPortalContextUseCase,
  ListPortalBookingsUseCase,
} from './portal.use-cases';
import { FakePortalStats, FakeStaffAccessReader, staffAccess } from './testing/portal-fakes';

const NOW = new Date('2026-11-19T09:00:00Z');

describe('Gym portal: context, overview, bookings', () => {
  let stats: FakePortalStats;
  let access: PortalAccess;
  const clock = new FixedClock(NOW);

  beforeEach(() => {
    stats = new FakePortalStats();
    access = new PortalAccess(
      new FakeStaffAccessReader({
        owner: [staffAccess('OWNER')],
        manager: [staffAccess('BRANCH_MANAGER', 'b1')],
        desk: [staffAccess('FRONT_DESK', 'b1')],
      }),
    );
  });

  it('tells the portal who the caller is and what they can do', async () => {
    const context = await new GetPortalContextUseCase(access).execute('desk');

    expect(context.access.role).toBe('FRONT_DESK');
    expect(context.permissions).toEqual(['CHECK_IN']);
    await expect(new GetPortalContextUseCase(access).execute('member')).rejects.toBeInstanceOf(
      NotGymStaffError,
    );
  });

  it('adds up reach, bookings and money for the last 30 days', async () => {
    stats.followers = 120;
    stats.newFollowers = 14;
    stats.counters = [
      { day: new Date('2026-11-19T00:00:00Z'), profileViews: 150, postViews: 600 },
      { day: new Date('2026-11-01T00:00:00Z'), profileViews: 50, postViews: 100 },
      // Older than the window: ignored.
      { day: new Date('2026-10-01T00:00:00Z'), profileViews: 999, postViews: 999 },
    ];
    stats.facts = [
      {
        status: 'CONFIRMED',
        paidAt: new Date('2026-11-18T10:00:00Z'),
        confirmedAt: new Date('2026-11-19T08:00:00Z'),
        totalAmount: 749,
        commission: '59.90',
      },
      {
        status: 'ISSUED',
        paidAt: new Date('2026-11-19T07:00:00Z'),
        confirmedAt: null,
        totalAmount: 599,
        commission: null,
      },
    ];

    const overview = await new GetOverviewUseCase(access, stats, clock).execute('owner');

    expect(overview).toMatchObject({
      periodDays: 30,
      followers: 120,
      newFollowers: 14,
      profileViews: 200,
      postViews: 700,
      bookings: 2,
      checkIns: 1,
      conversionRate: 0.01,
      sales: 749,
      commission: '59.90',
      payout: '689.10',
    });
    expect(overview.daily).toHaveLength(30);
    expect(overview.daily.at(-1)).toEqual({
      day: '2026-11-19',
      profileViews: 150,
      postViews: 600,
      bookings: 1,
    });
  });

  it('keeps a branch manager to their branch and the front desk out', async () => {
    await new GetOverviewUseCase(access, stats, clock).execute('manager');
    expect(stats.scopes[0]).toEqual({ gymId: 'gym1', branchId: 'b1' });

    await expect(
      new GetOverviewUseCase(access, stats, clock).execute('desk'),
    ).rejects.toBeInstanceOf(PortalPermissionDeniedError);
  });

  it('masks phones and reports overdue paid codes as expired', async () => {
    stats.records = [
      {
        id: 'bk1',
        code: 'WZ-7K42',
        status: 'ISSUED',
        planMonths: 3,
        totalAmount: 749,
        branchDistrict: 'Al Malqa',
        memberFirstName: 'Sara',
        memberPhone: '+966501234412',
        createdAt: new Date('2026-11-01T10:00:00Z'),
        paidAt: new Date('2026-11-01T10:01:00Z'),
        confirmedAt: null,
        expiresAt: new Date('2026-11-08T10:01:00Z'),
      },
    ];

    const expired = await new ListPortalBookingsUseCase(access, stats, clock).execute(
      'owner',
      'EXPIRED',
    );
    const issued = await new ListPortalBookingsUseCase(access, stats, clock).execute(
      'owner',
      'ISSUED',
    );

    expect(expired).toEqual([
      expect.objectContaining({ status: 'EXPIRED', memberMaskedPhone: '05XX XXX 412' }),
    ]);
    expect(issued).toEqual([]);
  });
});
