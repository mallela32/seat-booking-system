import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from '../../../src/handlers/api/get-hold';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

function makeEvent(headers: Record<string, string>, pathParameters: Record<string, string> | null): APIGatewayProxyEvent {
  return { headers, pathParameters } as unknown as APIGatewayProxyEvent;
}

describe('get-hold handler', () => {
  it('returns the hold', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { holdId: 'h1', status: 'ACTIVE' } });
    const res = await handler(makeEvent({ 'x-user-id': 'u1' }, { holdId: 'h1' }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).holdId).toBe('h1');
  });

  it('returns 401 without x-user-id', async () => {
    const res = await handler(makeEvent({}, { holdId: 'h1' }));
    expect(res.statusCode).toBe(401);
  });

  it('returns 404 for a missing hold', async () => {
    ddbMock.on(GetCommand).resolves({});
    const res = await handler(makeEvent({ 'x-user-id': 'u1' }, { holdId: 'missing' }));
    expect(res.statusCode).toBe(404);
  });
});
