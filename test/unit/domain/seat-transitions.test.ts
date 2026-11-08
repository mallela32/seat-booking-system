import {
  isSeatAvailableForHold,
  isHeldByHold,
  holdCondition,
  heldByHoldCondition,
} from '../../../src/domain/seat-transitions';

describe('isSeatAvailableForHold', () => {
  it('is available when status is AVAILABLE', () => {
    expect(isSeatAvailableForHold({ status: 'AVAILABLE', holdExpiresAt: undefined }, new Date())).toBe(true);
  });

  it('is not available when HELD and not yet expired', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const future = new Date('2026-01-01T00:05:00Z').toISOString();
    expect(isSeatAvailableForHold({ status: 'HELD', holdExpiresAt: future }, now)).toBe(false);
  });

  it('is available when HELD but the hold has expired (lazy expiry)', () => {
    const now = new Date('2026-01-01T00:10:00Z');
    const past = new Date('2026-01-01T00:05:00Z').toISOString();
    expect(isSeatAvailableForHold({ status: 'HELD', holdExpiresAt: past }, now)).toBe(true);
  });

  it('is not available when BOOKED', () => {
    expect(isSeatAvailableForHold({ status: 'BOOKED', holdExpiresAt: undefined }, new Date())).toBe(false);
  });
});

describe('isHeldByHold', () => {
  it('matches a HELD seat with the same holdId', () => {
    expect(isHeldByHold({ status: 'HELD', holdId: 'h1' }, 'h1')).toBe(true);
  });

  it('does not match a different holdId', () => {
    expect(isHeldByHold({ status: 'HELD', holdId: 'h1' }, 'h2')).toBe(false);
  });

  it('does not match a non-HELD seat', () => {
    expect(isHeldByHold({ status: 'AVAILABLE', holdId: undefined }, 'h1')).toBe(false);
  });
});

describe('holdCondition', () => {
  it('builds a condition expression with the current timestamp', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const { expression, values } = holdCondition(now);
    expect(expression).toContain(':available');
    expect(values[':now']).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('heldByHoldCondition', () => {
  it('builds a condition expression keyed on the holdId', () => {
    const { expression, values } = heldByHoldCondition('h1');
    expect(expression).toContain('holdId');
    expect(values[':holdId']).toBe('h1');
  });
});
