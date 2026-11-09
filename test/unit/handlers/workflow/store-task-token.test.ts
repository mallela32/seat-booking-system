import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { handler } from '../../../../src/handlers/workflow/store-task-token';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

describe('store-task-token handler', () => {
  it('stores the execution ARN and task token on the hold', async () => {
    ddbMock.on(UpdateCommand).resolves({});
    await handler({ holdId: 'h1', executionArn: 'arn:execution', taskToken: 'token' });
    expect(ddbMock).toHaveReceivedCommandWith(UpdateCommand, {
      ExpressionAttributeValues: expect.objectContaining({
        ':executionArn': 'arn:execution',
        ':taskToken': 'token',
      }),
    });
  });
});
