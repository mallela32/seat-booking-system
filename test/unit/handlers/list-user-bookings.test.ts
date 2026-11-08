import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../../../src/handlers/api/list-user-bookings';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

function makeEvent(headers: Record<string, string>): APIGatewayProxyEvent {
  return { headers } as unknown as APIGatewayProxyEvent;
}

describe('list-user-bookings handler', () => {
  it('returns bookings for the user', async () => {
    ddbMock.on(QueryCommand).resolves({ Items: [{ bookingId: 'b1' }] });
    const res = await handler(makeEvent({ 'x-user-id': 'u1' }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).bookings).toHaveLength(1);
  });

  it('returns 401 without x-user-id', async () => {
    const res = await handler(makeEvent({}));
    expect(res.statusCode).toBe(401);
  });
});
