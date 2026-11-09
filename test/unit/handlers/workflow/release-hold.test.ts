import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../../src/handlers/workflow/release-hold';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

describe('release-hold handler', () => {
  it.each(['RELEASED', 'PAYMENT_FAILED'] as const)('releases the seat with status %s', async (newStatus) => {
    ddbMock.on(TransactWriteCommand).resolves({});
    await handler({ eventId: 'e1', seatId: 'A1', holdId: 'h1', newStatus });
    expect(ddbMock).toHaveReceivedCommandWith(TransactWriteCommand, {
      TransactItems: expect.arrayContaining([
        expect.objectContaining({
          Update: expect.objectContaining({
            ExpressionAttributeValues: expect.objectContaining({ ':newStatus': newStatus }),
          }),
        }),
      ]),
    });
  });
});
