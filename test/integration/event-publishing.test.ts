import { randomUUID } from 'crypto';
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import type { AttributeValue as LambdaAttributeValue, DynamoDBRecord } from 'aws-lambda';
import { Kafka } from 'kafkajs';
import { docClient } from '../../src/repositories/dynamo-client';
import { EventsRepository } from '../../src/repositories/events-repository';
import { SeatsRepository } from '../../src/repositories/seats-repository';
import { mapHoldStreamRecordToEvent } from '../../src/events/map-hold-change';
import type { EventEnvelope } from '../../src/events/types';

// Own table/topic names (see kafka-dedup.test.ts for why): this test drives real hold/confirm
// repository calls, maps the resulting Hold item changes the way the EventPublisher Lambda
// would, and publishes + consumes them against real local infra.
const TABLE_NAME = 'SeatBookingEventPublishingTest';
const TOPIC = `booking-events-publishing-test-${randomUUID()}`;
const rawClient = new DynamoDBClient({ endpoint: process.env.DYNAMODB_ENDPOINT });
const kafka = new Kafka({ brokers: (process.env.KAFKA_BROKERS as string).split(','), clientId: 'test' });

let processMessage: typeof import('../../src/handlers/streaming/notification-consumer').processMessage;
let publishEvent: typeof import('../../src/handlers/streaming/event-publisher').publishEvent;

beforeAll(async () => {
  process.env.TABLE_NAME = TABLE_NAME;
  process.env.KAFKA_TOPIC = TOPIC;
  ({ processMessage } = await import('../../src/handlers/streaming/notification-consumer'));
  ({ publishEvent } = await import('../../src/handlers/streaming/event-publisher'));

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

  const admin = kafka.admin();
  await admin.connect();
  await admin.createTopics({ topics: [{ topic: TOPIC, numPartitions: 1 }] });
  await admin.disconnect();
}, 30000);

afterAll(async () => {
  await rawClient.send(new DeleteTableCommand({ TableName: TABLE_NAME }));
  const admin = kafka.admin();
  await admin.connect();
  await admin.deleteTopics({ topics: [TOPIC] });
  await admin.disconnect();
}, 30000);

function image(obj: Record<string, unknown>): Record<string, LambdaAttributeValue> {
  return marshall(obj, { removeUndefinedValues: true }) as unknown as Record<string, LambdaAttributeValue>;
}

function holdRecord(eventName: DynamoDBRecord['eventName'], newHold: Record<string, unknown>, oldHold?: Record<string, unknown>): DynamoDBRecord {
  return {
    eventName,
    dynamodb: {
      Keys: { PK: { S: `HOLD#${newHold.holdId}` }, SK: { S: 'META' } },
      NewImage: image(newHold),
      OldImage: oldHold ? image(oldHold) : undefined,
      ApproximateCreationDateTime: Date.now() / 1000,
    },
  };
}

describe('event publishing end to end (hold -> confirm produces SeatHeld and BookingConfirmed)', () => {
  it('publishes and consumes both events exactly once', async () => {
    const eventsRepository = new EventsRepository(docClient, TABLE_NAME);
    const seatsRepository = new SeatsRepository(docClient, TABLE_NAME);

    const showId = randomUUID();
    await eventsRepository.createEvent(
      { eventId: showId, name: 'Show', venue: 'Hall', startsAt: new Date().toISOString(), totalSeats: 1 },
      ['A1'],
    );

    const hold = await seatsRepository.holdSeat({
      eventId: showId,
      seatId: 'A1',
      userId: 'u1',
      holdId: randomUUID(),
      holdTtlSeconds: 300,
    });
    const seatHeldEvent = mapHoldStreamRecordToEvent(holdRecord('INSERT', { ...hold }));
    expect(seatHeldEvent?.type).toBe('SeatHeld');
    await publishEvent(seatHeldEvent as EventEnvelope);

    const booking = await seatsRepository.confirmBooking({
      eventId: showId,
      seatId: 'A1',
      holdId: hold.holdId,
      bookingId: randomUUID(),
      userId: 'u1',
      paymentId: randomUUID(),
    });
    const bookingConfirmedEvent = mapHoldStreamRecordToEvent(
      holdRecord(
        'MODIFY',
        { ...hold, status: 'CONFIRMED', bookingId: booking.bookingId, paymentId: booking.paymentId },
        { ...hold, status: 'ACTIVE' },
      ),
    );
    expect(bookingConfirmedEvent?.type).toBe('BookingConfirmed');
    await publishEvent(bookingConfirmedEvent as EventEnvelope);

    const consumer = kafka.consumer({ groupId: `publishing-test-${randomUUID()}` });
    await consumer.connect();
    await consumer.subscribe({ topic: TOPIC, fromBeginning: true });

    const seenTypes: string[] = [];
    const processedResults: boolean[] = [];
    await new Promise<void>((resolve, reject) => {
      consumer
        .run({
          eachMessage: async ({ message }) => {
            const raw = message.value?.toString('utf8') ?? '';
            seenTypes.push((JSON.parse(raw) as EventEnvelope).type);
            processedResults.push(await processMessage(raw));
            if (seenTypes.length === 2) resolve();
          },
        })
        .catch(reject);
      setTimeout(() => reject(new Error('timed out waiting for both events')), 20000);
    });
    await consumer.disconnect();

    expect(seenTypes.sort()).toEqual(['BookingConfirmed', 'SeatHeld']);
    expect(processedResults).toEqual([true, true]);
  }, 30000);
});
