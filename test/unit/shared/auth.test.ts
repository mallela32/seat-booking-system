import { APIGatewayProxyEvent } from 'aws-lambda';
import { getUserId } from '../../../src/shared/auth';
import { UnauthorizedError } from '../../../src/shared/errors';

function eventWithHeaders(headers: Record<string, string>): APIGatewayProxyEvent {
  return { headers } as unknown as APIGatewayProxyEvent;
}

describe('getUserId', () => {
  it('reads x-user-id case-insensitively', () => {
    expect(getUserId(eventWithHeaders({ 'X-User-Id': 'u1' }))).toBe('u1');
  });

  it('throws UnauthorizedError when missing', () => {
    expect(() => getUserId(eventWithHeaders({}))).toThrow(UnauthorizedError);
  });
});
