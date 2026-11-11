export type DomainEventType =
  | 'SeatHeld'
  | 'BookingConfirmed'
  | 'HoldExpired'
  | 'HoldReleased'
  | 'PaymentFailed';

export interface EventEnvelope<T = Record<string, unknown>> {
  eventId: string;
  type: DomainEventType;
  version: 1;
  occurredAt: string;
  correlationId: string;
  data: T;
}

interface HoldLifecycleData {
  showId: string;
  seatId: string;
  holdId: string;
  userId: string;
}

export interface SeatHeldData extends HoldLifecycleData {
  expiresAt: string;
}

export interface BookingConfirmedData extends HoldLifecycleData {
  bookingId: string;
  paymentId: string;
}

export type HoldExpiredData = HoldLifecycleData;
export type HoldReleasedData = HoldLifecycleData;
export type PaymentFailedData = HoldLifecycleData;
