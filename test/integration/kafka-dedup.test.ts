import { randomUUID } from 'crypto';
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';
import { Kafka } from 'kafkajs';

// A table name and a topic name distinct from anything else that might run against the same
// local DynamoDB/Redpanda instances (hold-lifecycle.test.ts uses the shared TABLE_NAME
// default; a fresh topic avoids ever reading stray messages left over from a previous run).
// notification-consumer reads TABLE_NAME via loadConfig() at module-load time, so it's
// imported dynamically below, after the override — a static top-level import would be
// hoisted ahead of it.
const TABLE_NAME = 'SeatBookingKafkaDedupTest';
const TOPIC = `booking-events-dedup-test-${randomUUID()}`;
const rawClient = new DynamoDBClient({ endpoint: process.env.DYNAMODB_ENDPOINT });
const kafka = new Kafka({ brokers: (process.env.KAFKA_BROKERS as string).split(','), clientId: 'test' });

let processMessage: typeof import('../../src/handlers/streaming/notification-consumer').processMessage;

beforeAll(async () => {
  process.env.TABLE_NAME = TABLE_NAME;
  ({ processMessage } = await import('../../src/handlers/streaming/notification-consumer'));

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

describe('Kafka event dedup against local Redpanda', () => {
  it('processes an event exactly once even when the same message is published twice', async () => {
    const producer = kafka.producer();
    const consumer = kafka.consumer({ groupId: `dedup-test-${randomUUID()}` });
    await producer.connect();
    await consumer.connect();
    await consumer.subscribe({ topic: TOPIC, fromBeginning: true });

    const event = {
      eventId: randomUUID(),
      type: 'HoldExpired',
      version: 1,
      occurredAt: new Date().toISOString(),
      correlationId: 'h1',
      data: { showId: 'show1', seatId: 'A1', holdId: 'h1', userId: 'u1' },
    };
    const value = JSON.stringify(event);

    // Publish the same event twice, simulating a Kafka redelivery.
    await producer.send({ topic: TOPIC, messages: [{ key: 'show1#A1', value }, { key: 'show1#A1', value }] });

    const results: boolean[] = [];
    await new Promise<void>((resolve, reject) => {
      consumer
        .run({
          eachMessage: async ({ message }) => {
            results.push(await processMessage(message.value?.toString('utf8') ?? ''));
            if (results.length === 2) resolve();
          },
        })
        .catch(reject);
      setTimeout(() => reject(new Error('timed out waiting for both deliveries')), 20000);
    });

    await producer.disconnect();
    await consumer.disconnect();

    expect(results.filter(Boolean)).toHaveLength(1);
    expect(results.filter((r) => !r)).toHaveLength(1);
  }, 30000);
});
