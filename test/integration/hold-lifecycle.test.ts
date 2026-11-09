import { randomUUID } from 'crypto';
import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
} from '@aws-sdk/client-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { SendTaskSuccessCommand, SFNClient } from '@aws-sdk/client-sfn';
import { doHold } from '../../src/handlers/api/hold-seat';
import { doConfirm } from '../../src/handlers/api/confirm-hold';
import { doRelease } from '../../src/handlers/api/release-hold';
import { handler as storeTaskToken } from '../../src/handlers/workflow/store-task-token';
import { handler as confirmBooking } from '../../src/handlers/workflow/confirm-booking';
import { handler as expireHold } from '../../src/handlers/workflow/expire-hold';
import { handler as releaseHold } from '../../src/handlers/workflow/release-hold';
import { docClient } from '../../src/repositories/dynamo-client';
import { EventsRepository } from '../../src/repositories/events-repository';
import { SeatsRepository } from '../../src/repositories/seats-repository';
import { HoldsRepository } from '../../src/repositories/holds-repository';
import { BookingsRepository } from '../../src/repositories/bookings-repository';
import { ForbiddenError, HoldExpiredError } from '../../src/shared/errors';

// TABLE_NAME is set by test/setup-env.ts and is what the handlers under test read via
// loadConfig(). The Step Functions state machine itself is not deployed locally, so each test
// drives the workflow Lambdas by hand at the point the state machine would have invoked them.
const TABLE_NAME = process.env.TABLE_NAME as string;
const rawClient = new DynamoDBClient({ endpoint: process.env.DYNAMODB_ENDPOINT });
const sfnMock = mockClient(SFNClient);

const eventsRepository = new EventsRepository(docClient, TABLE_NAME);
const seatsRepository = new SeatsRepository(docClient, TABLE_NAME);
const holdsRepository = new HoldsRepository(docClient, TABLE_NAME);
const bookingsRepository = new BookingsRepository(docClient, TABLE_NAME);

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

beforeEach(() => sfnMock.reset());

async function holdASeat(userId: string): Promise<{ eventId: string; seatId: string; holdId: string }> {
  const eventId = randomUUID();
  const seatId = 'A1';
  await eventsRepository.createEvent(
    { eventId, name: 'Show', venue: 'Hall', startsAt: new Date().toISOString(), totalSeats: 1 },
    [seatId],
  );
  sfnMock.on(SendTaskSuccessCommand).resolves({});
  const hold = await doHold({ eventId, seatId, userId });
  await storeTaskToken({ holdId: hold.holdId, executionArn: `arn:execution:${hold.holdId}`, taskToken: 'tok' });
  return { eventId, seatId, holdId: hold.holdId };
}

describe('hold lifecycle', () => {
  it('hold -> confirm -> booking exists, seat BOOKED', async () => {
    const { eventId, seatId, holdId } = await holdASeat('u1');

    const result = await doConfirm({ holdId, userId: 'u1', paymentToken: 'tok_ok' });
    expect(result.status).toBe('CONFIRMING');

    const sentCommand = sfnMock.commandCalls(SendTaskSuccessCommand)[0];
    const output = JSON.parse(sentCommand?.args[0]?.input?.output as string);
    const booking = await confirmBooking(output);

    expect((await seatsRepository.getSeat(eventId, seatId))?.status).toBe('BOOKED');
    expect((await bookingsRepository.getBooking(booking.bookingId))?.holdId).toBe(holdId);
  });

  it('hold -> wait past TTL -> seat AVAILABLE, hold EXPIRED', async () => {
    const { eventId, seatId, holdId } = await holdASeat('u1');

    await expireHold({ eventId, seatId, holdId });

    expect((await seatsRepository.getSeat(eventId, seatId))?.status).toBe('AVAILABLE');
    expect((await holdsRepository.getHold(holdId))?.status).toBe('EXPIRED');
  });

  it('hold -> confirm with tok_fail -> seat AVAILABLE, hold PAYMENT_FAILED', async () => {
    const { eventId, seatId, holdId } = await holdASeat('u1');

    const result = await doConfirm({ holdId, userId: 'u1', paymentToken: 'tok_fail' });
    expect(result.status).toBe('CONFIRMING');

    await releaseHold({ eventId, seatId, holdId, newStatus: 'PAYMENT_FAILED' });

    expect((await seatsRepository.getSeat(eventId, seatId))?.status).toBe('AVAILABLE');
    expect((await holdsRepository.getHold(holdId))?.status).toBe('PAYMENT_FAILED');
  });

  it('hold -> release -> seat AVAILABLE, hold RELEASED', async () => {
    const { eventId, seatId, holdId } = await holdASeat('u1');

    const result = await doRelease({ holdId, userId: 'u1' });
    expect(result.status).toBe('ACTIVE');

    await releaseHold({ eventId, seatId, holdId, newStatus: 'RELEASED' });

    expect((await seatsRepository.getSeat(eventId, seatId))?.status).toBe('AVAILABLE');
    expect((await holdsRepository.getHold(holdId))?.status).toBe('RELEASED');
  });

  it('confirming an expired hold returns 410 HOLD_EXPIRED', async () => {
    const { eventId, seatId, holdId } = await holdASeat('u1');
    await expireHold({ eventId, seatId, holdId });

    await expect(doConfirm({ holdId, userId: 'u1', paymentToken: 'tok_ok' })).rejects.toThrow(HoldExpiredError);
  });

  it('another user confirming the hold returns 403 FORBIDDEN', async () => {
    const { holdId } = await holdASeat('u1');

    await expect(doConfirm({ holdId, userId: 'u2', paymentToken: 'tok_ok' })).rejects.toThrow(ForbiddenError);
  });
});
