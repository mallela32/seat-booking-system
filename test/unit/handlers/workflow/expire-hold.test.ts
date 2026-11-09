import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../../src/handlers/workflow/expire-hold';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

describe('expire-hold handler', () => {
  it('releases the seat and marks the hold EXPIRED', async () => {
    ddbMock.on(TransactWriteCommand).resolves({});
    await handler({ eventId: 'e1', seatId: 'A1', holdId: 'h1' });
    expect(ddbMock).toHaveReceivedCommandWith(TransactWriteCommand, {
      TransactItems: expect.arrayContaining([
        expect.objectContaining({
          Update: expect.objectContaining({
            ExpressionAttributeValues: expect.objectContaining({ ':newStatus': 'EXPIRED' }),
          }),
        }),
      ]),
    });
  });
});
