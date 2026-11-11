import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { ProcessedEventsRepository } from '../../../src/repositories/processed-events-repository';

const ddbMock = mockClient(DynamoDBDocumentClient);
const repo = new ProcessedEventsRepository(ddbMock as unknown as DynamoDBDocumentClient, 'SeatBooking');

beforeEach(() => ddbMock.reset());

describe('ProcessedEventsRepository', () => {
  it('returns true the first time an event is marked processed', async () => {
    ddbMock.on(PutCommand).resolves({});
    expect(await repo.markProcessed('evt1')).toBe(true);
    expect(ddbMock).toHaveReceivedCommandWith(PutCommand, {
      Item: expect.objectContaining({ PK: 'PROCESSED#evt1', SK: 'META' }),
      ConditionExpression: 'attribute_not_exists(PK)',
    });
  });

  it('returns false when the event was already processed', async () => {
    ddbMock.on(PutCommand).rejects(new ConditionalCheckFailedException({ message: 'exists', $metadata: {} }));
    expect(await repo.markProcessed('evt1')).toBe(false);
  });

  it('propagates unrelated errors', async () => {
    ddbMock.on(PutCommand).rejects(new Error('boom'));
    await expect(repo.markProcessed('evt1')).rejects.toThrow('boom');
  });
});
