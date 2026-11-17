import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { BookingsRepository } from '../../../src/repositories/bookings-repository';

const ddbMock = mockClient(DynamoDBDocumentClient);
const repo = new BookingsRepository(ddbMock as unknown as DynamoDBDocumentClient, 'SeatBooking');

beforeEach(() => ddbMock.reset());

describe('BookingsRepository', () => {
  it('gets a booking', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { bookingId: 'b1' } });
    expect((await repo.getBooking('b1'))?.bookingId).toBe('b1');
  });

  it('lists a user bookings via GSI1', async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [{ bookingId: 'b1' }] });
    const bookings = await repo.listBookingsByUser('u1');
    expect(bookings).toHaveLength(1);
    const calls = ddbMock.commandCalls(QueryCommand);
    expect(calls[0]?.args[0].input.IndexName).toBe('GSI1');
  });

  it('returns an empty array when the user has no bookings', async () => {
    ddbMock.on(QueryCommand).resolves({});
    expect(await repo.listBookingsByUser('u1')).toEqual([]);
  });
});
