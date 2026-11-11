export type SeatStatus = 'AVAILABLE' | 'HELD' | 'BOOKED';

export type HoldStatus =
  | 'ACTIVE'
  | 'CONFIRMING'
  | 'CONFIRMED'
  | 'EXPIRED'
  | 'RELEASED'
  | 'PAYMENT_FAILED';

export interface EventEntity {
  eventId: string;
  name: string;
  venue: string;
  startsAt: string;
  totalSeats: number;
}

export interface SeatEntity {
  eventId: string;
  seatId: string;
  status: SeatStatus;
  holdId?: string;
  heldBy?: string;
  holdExpiresAt?: string;
  bookingId?: string;
  version: number;
}

export interface HoldEntity {
  holdId: string;
  eventId: string;
  seatId: string;
  userId: string;
  status: HoldStatus;
  expiresAt: string;
  createdAt: string;
  executionArn?: string;
  taskToken?: string;
  bookingId?: string;
  paymentId?: string;
}

export interface BookingEntity {
  bookingId: string;
  holdId: string;
  eventId: string;
  seatId: string;
  userId: string;
  paymentId: string;
  createdAt: string;
}
