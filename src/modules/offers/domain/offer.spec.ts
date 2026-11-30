import { offerDisplayStatus, offerProblem, percentOff, windowsOverlap } from './offer';

const NOW = new Date('2026-11-20T10:00:00Z');
const at = (iso: string): Date => new Date(iso);

describe('offers', () => {
  it('shows approved offers by their window', () => {
    const window = { startsAt: at('2026-11-25T00:00:00Z'), endsAt: at('2026-12-10T00:00:00Z') };
    expect(offerDisplayStatus('LIVE', window, NOW)).toBe('SCHEDULED');
    expect(offerDisplayStatus('LIVE', window, at('2026-11-26T00:00:00Z'))).toBe('LIVE');
    expect(offerDisplayStatus('LIVE', window, at('2026-12-10T00:00:00Z'))).toBe('ENDED');
    expect(offerDisplayStatus('PENDING_REVIEW', window, NOW)).toBe('PENDING_REVIEW');
  });

  it('validates a proposed offer', () => {
    const base = { price: 449, startsAt: NOW, endsAt: at('2026-12-20T00:00:00Z') };
    expect(offerProblem(base, 599, NOW)).toBeNull();
    expect(offerProblem({ ...base, price: 599 }, 599, NOW)).toBe('PRICE_NOT_LOWER');
    expect(offerProblem({ ...base, endsAt: NOW }, 599, NOW)).toBe('ENDS_BEFORE_START');
    expect(
      offerProblem(
        { ...base, startsAt: at('2026-01-01T00:00:00Z'), endsAt: at('2026-02-01T00:00:00Z') },
        599,
        NOW,
      ),
    ).toBe('ALREADY_ENDED');
    expect(offerProblem({ ...base, endsAt: at('2027-06-01T00:00:00Z') }, 599, NOW)).toBe(
      'TOO_LONG',
    );
  });

  it('detects overlapping windows and computes % off', () => {
    const a = { startsAt: at('2026-11-01T00:00:00Z'), endsAt: at('2026-11-15T00:00:00Z') };
    expect(
      windowsOverlap(a, {
        startsAt: at('2026-11-14T00:00:00Z'),
        endsAt: at('2026-11-20T00:00:00Z'),
      }),
    ).toBe(true);
    expect(
      windowsOverlap(a, {
        startsAt: at('2026-11-15T00:00:00Z'),
        endsAt: at('2026-11-20T00:00:00Z'),
      }),
    ).toBe(false);
    expect(percentOff(449, 599)).toBe(25);
  });
});
