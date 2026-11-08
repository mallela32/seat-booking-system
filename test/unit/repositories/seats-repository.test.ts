import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { SeatsRepository } from '../../../src/repositories/seats-repository';
import { SeatUnavailableError } from '../../../src/shared/errors';

const ddbMock = mockClient(DynamoDBDocumentClient);
const repo = new SeatsRepository(ddbMock as unknown as DynamoDBDocumentClient, 'SeatBooking');

beforeEach(() => ddbMock.reset());

describe('SeatsRepository', () => {
  it('gets a seat', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { seatId: 'A1', status: 'AVAILABLE' } });
    expect((await repo.getSeat('e1', 'A1'))?.status).toBe('AVAILABLE');
  });

  it('holds a seat via a transactional write', async () => {
    ddbMock.on(TransactWriteCommand).resolves({});

    const hold = await repo.holdSeat({
      eventId: 'e1',
      seatId: 'A1',
      userId: 'u1',
      holdId: 'h1',
      holdTtlSeconds: 300,
      now: new Date('2026-01-01T00:00:00Z'),
    });

    expect(hold).toMatchObject({ holdId: 'h1', status: 'ACTIVE', eventId: 'e1', seatId: 'A1' });
    expect(ddbMock).toHaveReceivedCommandTimes(TransactWriteCommand, 1);
  });

  it('maps a cancelled transaction to SeatUnavailableError on hold', async () => {
    ddbMock.on(TransactWriteCommand).rejects(
      new TransactionCanceledException({ message: 'cancelled', $metadata: {} }),
    );

    await expect(
      repo.holdSeat({ eventId: 'e1', seatId: 'A1', userId: 'u1', holdId: 'h1', holdTtlSeconds: 300 }),
    ).rejects.toThrow(SeatUnavailableError);
  });

  it('confirms a booking via a transactional write', async () => {
    ddbMock.on(TransactWriteCommand).resolves({});

    const booking = await repo.confirmBooking({
      eventId: 'e1',
      seatId: 'A1',
      holdId: 'h1',
      bookingId: 'b1',
      userId: 'u1',
      paymentId: 'p1',
      now: new Date('2026-01-01T00:00:00Z'),
    });

    expect(booking).toMatchObject({ bookingId: 'b1', holdId: 'h1', userId: 'u1' });
  });

  it('releases a seat via a transactional write', async () => {
    ddbMock.on(TransactWriteCommand).resolves({});
    await repo.releaseSeat({ eventId: 'e1', seatId: 'A1', holdId: 'h1', newHoldStatus: 'RELEASED' });
    expect(ddbMock).toHaveReceivedCommandTimes(TransactWriteCommand, 1);
  });

  it('propagates non-cancellation errors unchanged', async () => {
    ddbMock.on(TransactWriteCommand).rejects(new Error('boom'));
    await expect(
      repo.releaseSeat({ eventId: 'e1', seatId: 'A1', holdId: 'h1', newHoldStatus: 'RELEASED' }),
    ).rejects.toThrow('boom');
  });
});
