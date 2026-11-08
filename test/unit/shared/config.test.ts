import { loadConfig } from '../../../src/shared/config';

describe('loadConfig', () => {
  it('applies defaults', () => {
    const c = loadConfig({ TABLE_NAME: 't' });
    expect(c).toEqual({
      holdTtlSeconds: 300,
      tableName: 't',
      idempotencyTableName: 'SeatBookingIdempotency',
      kafkaTopic: 'booking-events',
      kafkaBrokers: [],
    });
  });
  it('parses overrides', () => {
    const c = loadConfig({ TABLE_NAME: 't', HOLD_TTL_SECONDS: '60', KAFKA_BROKERS: 'a:1, b:2' });
    expect(c.holdTtlSeconds).toBe(60);
    expect(c.kafkaBrokers).toEqual(['a:1', 'b:2']);
  });
  it('requires TABLE_NAME', () => {
    expect(() => loadConfig({})).toThrow('TABLE_NAME');
  });
  it.each(['0', '-1', 'abc', '1.5'])('rejects invalid TTL %s', (v) => {
    expect(() => loadConfig({ TABLE_NAME: 't', HOLD_TTL_SECONDS: v })).toThrow('HOLD_TTL_SECONDS');
  });
});
