import type { AttributeValue } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import type { DynamoDBRecord } from 'aws-lambda';
import { computeEventId } from './event-id';
import { DomainEventType, EventEnvelope } from './types';

interface HoldImage {
  holdId: string;
  eventId: string;
  seatId: string;
  userId: string;
  status: string;
  expiresAt?: string;
  bookingId?: string;
  paymentId?: string;
}

const EVENT_TYPE_FOR_STATUS: Partial<Record<string, DomainEventType>> = {
  CONFIRMED: 'BookingConfirmed',
  EXPIRED: 'HoldExpired',
  RELEASED: 'HoldReleased',
  PAYMENT_FAILED: 'PaymentFailed',
};

function toImage(av: Record<string, AttributeValue> | undefined): HoldImage | undefined {
  return av ? (unmarshall(av) as HoldImage) : undefined;
}

/**
 * Maps a DynamoDB Streams record for a Hold item to the domain event it represents, or
 * `undefined` if this particular change isn't one of the events in the Kafka envelope spec
 * (e.g. the ACTIVE -> CONFIRMING transition, or a REMOVE record).
 */
export function mapHoldStreamRecordToEvent(record: DynamoDBRecord): EventEnvelope | undefined {
  const keys = record.dynamodb?.Keys;
  const pk = keys?.PK?.S;
  const sk = keys?.SK?.S;
  if (!pk?.startsWith('HOLD#') || sk !== 'META') return undefined;

  const newImage = toImage(record.dynamodb?.NewImage as Record<string, AttributeValue> | undefined);
  if (!newImage) return undefined;

  const oldImage = toImage(record.dynamodb?.OldImage as Record<string, AttributeValue> | undefined);

  const type: DomainEventType | undefined =
    record.eventName === 'INSERT' && newImage.status === 'ACTIVE'
      ? 'SeatHeld'
      : oldImage && oldImage.status !== newImage.status
        ? EVENT_TYPE_FOR_STATUS[newImage.status]
        : undefined;
  if (!type) return undefined;

  const occurredAtSeconds = record.dynamodb?.ApproximateCreationDateTime ?? Date.now() / 1000;
  const occurredAtMs = Math.round(occurredAtSeconds * 1000);
  const eventId = computeEventId(`${pk}#${sk}`, newImage.status, occurredAtMs);

  const baseData = {
    showId: newImage.eventId,
    seatId: newImage.seatId,
    holdId: newImage.holdId,
    userId: newImage.userId,
  };

  const data =
    type === 'SeatHeld'
      ? { ...baseData, expiresAt: newImage.expiresAt }
      : type === 'BookingConfirmed'
        ? { ...baseData, bookingId: newImage.bookingId, paymentId: newImage.paymentId }
        : baseData;

  return {
    eventId,
    type,
    version: 1,
    occurredAt: new Date(occurredAtMs).toISOString(),
    correlationId: newImage.holdId,
    data,
  };
}
