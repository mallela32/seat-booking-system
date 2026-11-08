import { APIGatewayProxyEventHeaders } from 'aws-lambda';
import { toHttpError } from './errors';

export interface HttpResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

const headers = { 'content-type': 'application/json' };

export function json(statusCode: number, payload: unknown): HttpResponse {
  return { statusCode, headers: { ...headers }, body: JSON.stringify(payload) };
}

export function errorResponse(err: unknown): HttpResponse {
  const { statusCode, body } = toHttpError(err);
  return json(statusCode, body);
}

export function getHeader(
  headers: APIGatewayProxyEventHeaders | undefined,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value;
  }
  return undefined;
}
