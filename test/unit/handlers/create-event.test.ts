import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { BatchWriteCommand, DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../../../src/handlers/api/create-event';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

function makeEvent(body: unknown): APIGatewayProxyEvent {
  return { body: JSON.stringify(body), headers: {}, pathParameters: null } as unknown as APIGatewayProxyEvent;
}

describe('create-event handler', () => {
  it('creates an event with seats and returns 201', async () => {
    ddbMock.on(BatchWriteCommand).resolves({});
    const res = await handler(
      makeEvent({ name: 'Show', venue: 'Hall', startsAt: '2026-01-01T00:00:00Z', seatIds: ['A1', 'A2'] }),
    );
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.totalSeats).toBe(2);
    expect(body.eventId).toBeDefined();
  });

  it('returns 400 for an invalid body', async () => {
    const res = await handler(makeEvent({ name: '', venue: 'Hall', startsAt: 'not-a-date', seatIds: [] }));
    expect(res.statusCode).toBe(400);
  });

  it('returns 400 for a missing body', async () => {
    const res = await handler({ body: null, headers: {} } as unknown as APIGatewayProxyEvent);
    expect(res.statusCode).toBe(400);
  });
});
