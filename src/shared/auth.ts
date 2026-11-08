import { APIGatewayProxyEvent } from 'aws-lambda';
import { UnauthorizedError } from './errors';
import { getHeader } from './http';

export function getUserId(event: APIGatewayProxyEvent): string {
  const userId = getHeader(event.headers, 'x-user-id');
  if (!userId) throw new UnauthorizedError();
  return userId;
}
