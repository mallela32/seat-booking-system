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
