import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../../../src/handlers/api/list-seats';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

function makeEvent(pathParameters: Record<string, string> | null): APIGatewayProxyEvent {
  return { headers: {}, pathParameters } as unknown as APIGatewayProxyEvent;
}

describe('list-seats handler', () => {
  it('returns seats for an existing event', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { eventId: 'e1' } });
    ddbMock.on(QueryCommand).resolves({ Items: [{ seatId: 'A1' }] });
    const res = await handler(makeEvent({ eventId: 'e1' }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).seats).toHaveLength(1);
  });

  it('returns 404 for a missing event', async () => {
    ddbMock.on(GetCommand).resolves({});
    const res = await handler(makeEvent({ eventId: 'missing' }));
    expect(res.statusCode).toBe(404);
  });

  it('returns 400 for a missing eventId', async () => {
    const res = await handler(makeEvent(null));
    expect(res.statusCode).toBe(400);
  });
});
