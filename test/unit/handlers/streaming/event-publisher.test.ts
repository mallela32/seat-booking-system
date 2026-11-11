import type { AttributeValue as LambdaAttributeValue, DynamoDBStreamEvent } from 'aws-lambda';
import { marshall } from '@aws-sdk/util-dynamodb';

function image(obj: Record<string, unknown>): Record<string, LambdaAttributeValue> {
  return marshall(obj) as unknown as Record<string, LambdaAttributeValue>;
}

const connect = jest.fn().mockResolvedValue(undefined);
const send = jest.fn().mockResolvedValue(undefined);

jest.mock('../../../../src/clients/kafka-client', () => ({
  createProducer: () => ({ connect, send }),
}));

import { handler } from '../../../../src/handlers/streaming/event-publisher';

beforeEach(() => {
  connect.mockClear();
  send.mockClear();
});

function streamEvent(newStatus: string, oldStatus: string): DynamoDBStreamEvent {
  const hold = { holdId: 'h1', eventId: 'show1', seatId: 'A1', userId: 'u1', status: newStatus };
  const old = { ...hold, status: oldStatus };
  return {
    Records: [
      {
        eventName: 'MODIFY',
        dynamodb: {
          Keys: { PK: { S: 'HOLD#h1' }, SK: { S: 'META' } },
          NewImage: image(hold),
          OldImage: image(old),
          ApproximateCreationDateTime: 1700000000,
        },
      },
    ],
  };
}

describe('event-publisher handler', () => {
  it('publishes a mapped domain event to Kafka', async () => {
    await handler(streamEvent('EXPIRED', 'ACTIVE'));
    expect(connect).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    const call = send.mock.calls[0]?.[0];
    expect(call.topic).toBe('booking-events');
    const published = JSON.parse(call.messages[0].value);
    expect(published.type).toBe('HoldExpired');
  });

  it('skips records that do not map to a domain event', async () => {
    await handler(streamEvent('CONFIRMING', 'ACTIVE'));
    expect(send).not.toHaveBeenCalled();
  });
});
