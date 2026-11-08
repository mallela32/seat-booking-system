import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../../../src/handlers/api/get-booking';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

function makeEvent(headers: Record<string, string>, pathParameters: Record<string, string> | null): APIGatewayProxyEvent {
  return { headers, pathParameters } as unknown as APIGatewayProxyEvent;
}

describe('get-booking handler', () => {
  it('returns the booking', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { bookingId: 'b1' } });
    const res = await handler(makeEvent({ 'x-user-id': 'u1' }, { bookingId: 'b1' }));
    expect(res.statusCode).toBe(200);
  });

  it('returns 401 without x-user-id', async () => {
    const res = await handler(makeEvent({}, { bookingId: 'b1' }));
    expect(res.statusCode).toBe(401);
  });

  it('returns 404 for a missing booking', async () => {
    ddbMock.on(GetCommand).resolves({});
    const res = await handler(makeEvent({ 'x-user-id': 'u1' }, { bookingId: 'missing' }));
    expect(res.statusCode).toBe(404);
  });
});
