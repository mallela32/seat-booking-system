import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../../src/handlers/workflow/confirm-booking';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

describe('confirm-booking handler', () => {
  it('confirms the booking for the held seat', async () => {
    ddbMock.on(TransactWriteCommand).resolves({});
    const booking = await handler({
      eventId: 'e1',
      seatId: 'A1',
      holdId: 'h1',
      userId: 'u1',
      paymentId: 'p1',
    });
    expect(booking).toMatchObject({ eventId: 'e1', seatId: 'A1', holdId: 'h1', userId: 'u1', paymentId: 'p1' });
  });
});
