import { loadConfig } from '../../shared/config';
import { docClient } from '../../repositories/dynamo-client';
import { SeatsRepository } from '../../repositories/seats-repository';

const config = loadConfig();
const seatsRepository = new SeatsRepository(docClient, config.tableName);

export interface ReleaseHoldInput {
  eventId: string;
  seatId: string;
  holdId: string;
  newStatus: 'RELEASED' | 'PAYMENT_FAILED';
}

export const handler = async (event: ReleaseHoldInput): Promise<void> => {
  await seatsRepository.releaseSeat({
    eventId: event.eventId,
    seatId: event.seatId,
    holdId: event.holdId,
    newHoldStatus: event.newStatus,
  });
};
