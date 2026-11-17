import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { BatchWriteCommand, DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { EventsRepository } from '../../../src/repositories/events-repository';

const ddbMock = mockClient(DynamoDBDocumentClient);
const repo = new EventsRepository(ddbMock as unknown as DynamoDBDocumentClient, 'SeatBooking');

beforeEach(() => ddbMock.reset());

describe('EventsRepository', () => {
  it('creates an event item and one seat item per seat, batched', async () => {
    ddbMock.on(BatchWriteCommand).resolves({});

    await repo.createEvent(
      { eventId: 'e1', name: 'Show', venue: 'Hall', startsAt: '2026-01-01T00:00:00Z', totalSeats: 2 },
      ['A1', 'A2'],
    );

    expect(ddbMock).toHaveReceivedCommandTimes(BatchWriteCommand, 1);
    const calls = ddbMock.commandCalls(BatchWriteCommand);
    const items = calls[0]?.args[0].input.RequestItems?.SeatBooking;
    expect(items).toHaveLength(3);
  });

  it('chunks batch writes past 25 items', async () => {
    ddbMock.on(BatchWriteCommand).resolves({});
    const seatIds = Array.from({ length: 30 }, (_, i) => `A${i}`);

    await repo.createEvent(
      { eventId: 'e1', name: 'Show', venue: 'Hall', startsAt: '2026-01-01T00:00:00Z', totalSeats: 30 },
      seatIds,
    );

    expect(ddbMock).toHaveReceivedCommandTimes(BatchWriteCommand, 2);
  });

  it('gets an event', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { eventId: 'e1', name: 'Show' } });
    const event = await repo.getEvent('e1');
    expect(event?.eventId).toBe('e1');
  });

  it('returns undefined for a missing event', async () => {
    ddbMock.on(GetCommand).resolves({});
    expect(await repo.getEvent('missing')).toBeUndefined();
  });

  it('lists seats for an event', async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [{ seatId: 'A1' }, { seatId: 'A2' }] });
    const seats = await repo.listSeats('e1');
    expect(seats).toHaveLength(2);
  });

  it('returns an empty array when an event has no seats', async () => {
    ddbMock.on(QueryCommand).resolves({});
    expect(await repo.listSeats('e1')).toEqual([]);
  });
});
