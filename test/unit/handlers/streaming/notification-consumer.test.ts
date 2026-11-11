import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { processMessage } from '../../../../src/handlers/streaming/notification-consumer';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

const validEvent = {
  eventId: 'evt1',
  type: 'HoldExpired',
  version: 1,
  occurredAt: new Date().toISOString(),
  correlationId: 'h1',
  data: { showId: 'show1', seatId: 'A1', holdId: 'h1', userId: 'u1' },
};

describe('processMessage', () => {
  it('processes a new event and returns true', async () => {
    ddbMock.on(PutCommand).resolves({});
    await expect(processMessage(JSON.stringify(validEvent))).resolves.toBe(true);
  });

  it('skips a duplicate event and returns false', async () => {
    ddbMock.on(PutCommand).rejects(new ConditionalCheckFailedException({ message: 'exists', $metadata: {} }));
    await expect(processMessage(JSON.stringify(validEvent))).resolves.toBe(false);
  });

  it('rejects a message that fails schema validation', async () => {
    await expect(processMessage(JSON.stringify({ ...validEvent, type: 'NotAType' }))).rejects.toThrow();
  });

  it('rejects malformed JSON', async () => {
    await expect(processMessage('not json')).rejects.toThrow();
  });
});
