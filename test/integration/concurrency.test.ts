import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';
import { docClient } from '../../src/repositories/dynamo-client';
import { EventsRepository } from '../../src/repositories/events-repository';
import { SeatsRepository } from '../../src/repositories/seats-repository';
import { SeatUnavailableError } from '../../src/shared/errors';

const TABLE_NAME = 'SeatBookingIntegrationTest';
const rawClient = new DynamoDBClient({ endpoint: process.env.DYNAMODB_ENDPOINT });

beforeAll(async () => {
  await rawClient.send(
    new CreateTableCommand({
      TableName: TABLE_NAME,
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
      ],
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      BillingMode: 'PAY_PER_REQUEST',
    }),
  );
  await waitUntilTableExists({ client: rawClient, maxWaitTime: 30 }, { TableName: TABLE_NAME });
}, 30000);

afterAll(async () => {
  await rawClient.send(new DeleteTableCommand({ TableName: TABLE_NAME }));
});

describe('concurrent seat holds', () => {
  it('allows exactly one of 200 concurrent hold requests on the same seat to succeed', async () => {
    const eventsRepository = new EventsRepository(docClient, TABLE_NAME);
    const seatsRepository = new SeatsRepository(docClient, TABLE_NAME);

    await eventsRepository.createEvent(
      { eventId: 'e1', name: 'Show', venue: 'Hall', startsAt: new Date().toISOString(), totalSeats: 1 },
      ['A1'],
    );

    const attempts = Array.from({ length: 200 }, (_, i) =>
      seatsRepository
        .holdSeat({ eventId: 'e1', seatId: 'A1', userId: `u${i}`, holdId: `h${i}`, holdTtlSeconds: 300 })
        .then(() => 'success' as const)
        .catch((err) => {
          if (err instanceof SeatUnavailableError) return 'conflict' as const;
          throw err;
        }),
    );

    const results = await Promise.all(attempts);
    expect(results.filter((r) => r === 'success')).toHaveLength(1);
    expect(results.filter((r) => r === 'conflict')).toHaveLength(199);
  }, 60000);
});
