import { marshall } from '@aws-sdk/util-dynamodb';
import type { AttributeValue as LambdaAttributeValue, DynamoDBRecord } from 'aws-lambda';
import { mapHoldStreamRecordToEvent } from '../../../src/events/map-hold-change';

function image(obj: Record<string, unknown>): Record<string, LambdaAttributeValue> {
  return marshall(obj, { removeUndefinedValues: true }) as unknown as Record<string, LambdaAttributeValue>;
}

function holdRecord(
  eventName: DynamoDBRecord['eventName'],
  newStatus: string,
  oldStatus: string | undefined,
  extra: Record<string, unknown> = {},
): DynamoDBRecord {
  const base = { holdId: 'h1', eventId: 'show1', seatId: 'A1', userId: 'u1', status: newStatus, ...extra };
  return {
    eventName,
    dynamodb: {
      Keys: { PK: { S: 'HOLD#h1' }, SK: { S: 'META' } },
      NewImage: image(base),
      OldImage: oldStatus ? image({ ...base, status: oldStatus }) : undefined,
      ApproximateCreationDateTime: 1700000000,
    },
  };
}

describe('mapHoldStreamRecordToEvent', () => {
  it('maps a newly inserted ACTIVE hold to SeatHeld', () => {
    const event = mapHoldStreamRecordToEvent(
      holdRecord('INSERT', 'ACTIVE', undefined, { expiresAt: '2026-01-01T00:05:00Z' }),
    );
    expect(event?.type).toBe('SeatHeld');
    expect(event?.data).toMatchObject({ showId: 'show1', seatId: 'A1', holdId: 'h1', userId: 'u1' });
    expect(event?.correlationId).toBe('h1');
  });

  it('maps ACTIVE -> CONFIRMED to BookingConfirmed, including bookingId and paymentId', () => {
    const event = mapHoldStreamRecordToEvent(
      holdRecord('MODIFY', 'CONFIRMED', 'CONFIRMING', { bookingId: 'b1', paymentId: 'p1' }),
    );
    expect(event?.type).toBe('BookingConfirmed');
    expect(event?.data).toMatchObject({ bookingId: 'b1', paymentId: 'p1' });
  });

  it('maps ACTIVE -> EXPIRED to HoldExpired', () => {
    const event = mapHoldStreamRecordToEvent(holdRecord('MODIFY', 'EXPIRED', 'ACTIVE'));
    expect(event?.type).toBe('HoldExpired');
  });

  it('maps ACTIVE -> RELEASED to HoldReleased', () => {
    const event = mapHoldStreamRecordToEvent(holdRecord('MODIFY', 'RELEASED', 'ACTIVE'));
    expect(event?.type).toBe('HoldReleased');
  });

  it('maps CONFIRMING -> PAYMENT_FAILED to PaymentFailed', () => {
    const event = mapHoldStreamRecordToEvent(holdRecord('MODIFY', 'PAYMENT_FAILED', 'CONFIRMING'));
    expect(event?.type).toBe('PaymentFailed');
  });

  it('produces the same eventId for the same change delivered twice', () => {
    const record = holdRecord('MODIFY', 'EXPIRED', 'ACTIVE');
    const a = mapHoldStreamRecordToEvent(record);
    const b = mapHoldStreamRecordToEvent(record);
    expect(a?.eventId).toBe(b?.eventId);
  });

  it('returns undefined for the intermediate ACTIVE -> CONFIRMING transition', () => {
    expect(mapHoldStreamRecordToEvent(holdRecord('MODIFY', 'CONFIRMING', 'ACTIVE'))).toBeUndefined();
  });

  it('returns undefined for a non-Hold item', () => {
    const record: DynamoDBRecord = {
      eventName: 'MODIFY',
      dynamodb: {
        Keys: { PK: { S: 'EVENT#e1' }, SK: { S: 'SEAT#A1' } },
        NewImage: image({ status: 'HELD' }),
      },
    };
    expect(mapHoldStreamRecordToEvent(record)).toBeUndefined();
  });

  it('returns undefined when there is no NewImage (a REMOVE record)', () => {
    const record: DynamoDBRecord = {
      eventName: 'REMOVE',
      dynamodb: { Keys: { PK: { S: 'HOLD#h1' }, SK: { S: 'META' } } },
    };
    expect(mapHoldStreamRecordToEvent(record)).toBeUndefined();
  });
});
