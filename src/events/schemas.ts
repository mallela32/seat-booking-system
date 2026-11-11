import { z } from 'zod';
import { DomainEventType } from './types';

const holdLifecycleDataSchema = z.object({
  showId: z.string().min(1),
  seatId: z.string().min(1),
  holdId: z.string().min(1),
  userId: z.string().min(1),
});

export const seatHeldDataSchema = holdLifecycleDataSchema.extend({ expiresAt: z.string().min(1) });
export const bookingConfirmedDataSchema = holdLifecycleDataSchema.extend({
  bookingId: z.string().min(1),
  paymentId: z.string().min(1),
});
export const holdExpiredDataSchema = holdLifecycleDataSchema;
export const holdReleasedDataSchema = holdLifecycleDataSchema;
export const paymentFailedDataSchema = holdLifecycleDataSchema;

const dataSchemaByType: Record<DomainEventType, z.ZodTypeAny> = {
  SeatHeld: seatHeldDataSchema,
  BookingConfirmed: bookingConfirmedDataSchema,
  HoldExpired: holdExpiredDataSchema,
  HoldReleased: holdReleasedDataSchema,
  PaymentFailed: paymentFailedDataSchema,
};

export const eventEnvelopeSchema = z.object({
  eventId: z.string().min(1),
  type: z.enum(['SeatHeld', 'BookingConfirmed', 'HoldExpired', 'HoldReleased', 'PaymentFailed']),
  version: z.literal(1),
  occurredAt: z.string().min(1),
  correlationId: z.string().min(1),
  data: z.record(z.string(), z.unknown()),
});

/** Validates the envelope, then validates `data` against the schema for its `type`. */
export function parseEventEnvelope(raw: unknown): z.infer<typeof eventEnvelopeSchema> {
  const envelope = eventEnvelopeSchema.parse(raw);
  dataSchemaByType[envelope.type].parse(envelope.data);
  return envelope;
}
