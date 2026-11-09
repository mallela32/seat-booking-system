import { randomUUID } from 'crypto';
import { loadConfig } from '../../shared/config';
import { docClient } from '../../repositories/dynamo-client';
import { SeatsRepository } from '../../repositories/seats-repository';
import { BookingEntity } from '../../domain/types';

const config = loadConfig();
const seatsRepository = new SeatsRepository(docClient, config.tableName);

export interface ConfirmBookingInput {
  eventId: string;
  seatId: string;
  holdId: string;
  userId: string;
  paymentId: string;
}

export const handler = async (event: ConfirmBookingInput): Promise<BookingEntity> => {
  return seatsRepository.confirmBooking({
    eventId: event.eventId,
    seatId: event.seatId,
    holdId: event.holdId,
    userId: event.userId,
    paymentId: event.paymentId,
    bookingId: randomUUID(),
  });
};
