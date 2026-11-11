import { computeEventId } from '../../../src/events/event-id';

describe('computeEventId', () => {
  it('is deterministic for the same key, status and timestamp', () => {
    const a = computeEventId('HOLD#h1#META', 'EXPIRED', 1700000000000);
    const b = computeEventId('HOLD#h1#META', 'EXPIRED', 1700000000000);
    expect(a).toBe(b);
  });

  it('differs when the status differs', () => {
    const a = computeEventId('HOLD#h1#META', 'EXPIRED', 1700000000000);
    const b = computeEventId('HOLD#h1#META', 'RELEASED', 1700000000000);
    expect(a).not.toBe(b);
  });

  it('differs when the timestamp differs', () => {
    const a = computeEventId('HOLD#h1#META', 'EXPIRED', 1700000000000);
    const b = computeEventId('HOLD#h1#META', 'EXPIRED', 1700000000001);
    expect(a).not.toBe(b);
  });
});
