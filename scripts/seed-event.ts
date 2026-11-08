import { randomUUID } from 'crypto';
import { docClient } from '../src/repositories/dynamo-client';
import { EventsRepository } from '../src/repositories/events-repository';

async function main(): Promise<void> {
  const tableName = process.env.TABLE_NAME ?? 'SeatBooking';
  const seatCount = Number(process.env.SEAT_COUNT ?? '10');
  const eventId = process.env.EVENT_ID ?? randomUUID();
  const seatIds = Array.from({ length: seatCount }, (_, i) => `A${i + 1}`);

  const repository = new EventsRepository(docClient, tableName);
  await repository.createEvent(
    {
      eventId,
      name: process.env.EVENT_NAME ?? 'Test Show',
      venue: process.env.EVENT_VENUE ?? 'Test Hall',
      startsAt: process.env.EVENT_STARTS_AT ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      totalSeats: seatIds.length,
    },
    seatIds,
  );

  console.log(`Seeded event ${eventId} with ${seatIds.length} seats in table ${tableName}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
