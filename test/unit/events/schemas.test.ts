import { parseEventEnvelope } from '../../../src/events/schemas';

const validSeatHeld = {
  eventId: 'e1',
  type: 'SeatHeld',
  version: 1,
  occurredAt: new Date().toISOString(),
  correlationId: 'h1',
  data: { showId: 'show1', seatId: 'A1', holdId: 'h1', userId: 'u1', expiresAt: new Date().toISOString() },
};

describe('parseEventEnvelope', () => {
  it('accepts a valid SeatHeld event', () => {
    expect(parseEventEnvelope(validSeatHeld)).toEqual(validSeatHeld);
  });

  it('accepts a valid BookingConfirmed event', () => {
    const event = {
      ...validSeatHeld,
      type: 'BookingConfirmed',
      data: { showId: 'show1', seatId: 'A1', holdId: 'h1', userId: 'u1', bookingId: 'b1', paymentId: 'p1' },
    };
    expect(parseEventEnvelope(event)).toEqual(event);
  });

  it('rejects an unknown event type', () => {
    expect(() => parseEventEnvelope({ ...validSeatHeld, type: 'SomethingElse' })).toThrow();
  });

  it('rejects data that does not match the schema for its type', () => {
    expect(() => parseEventEnvelope({ ...validSeatHeld, data: { showId: 'show1' } })).toThrow();
  });

  it('rejects a non-1 version', () => {
    expect(() => parseEventEnvelope({ ...validSeatHeld, version: 2 })).toThrow();
  });
});
