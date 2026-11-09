import { z } from 'zod';
import {
  ForbiddenError,
  HoldExpiredError,
  HoldNotActiveError,
  HoldNotReadyError,
  NotFoundError,
  SeatUnavailableError,
  UnauthorizedError,
  ValidationError,
  toHttpError,
} from '../../../src/shared/errors';
import { errorResponse, getHeader, json } from '../../../src/shared/http';

describe('toHttpError', () => {
  it.each([
    [new ValidationError('bad'), 400, 'VALIDATION_ERROR'],
    [new UnauthorizedError(), 401, 'UNAUTHORIZED'],
    [new ForbiddenError(), 403, 'FORBIDDEN'],
    [new NotFoundError('x'), 404, 'NOT_FOUND'],
    [new SeatUnavailableError('A12'), 409, 'SEAT_UNAVAILABLE'],
    [new HoldExpiredError(), 410, 'HOLD_EXPIRED'],
    [new HoldNotActiveError('h1'), 409, 'HOLD_NOT_ACTIVE'],
    [new HoldNotReadyError('h1'), 409, 'HOLD_NOT_READY'],
  ])('maps %p', (err, status, code) => {
    const r = toHttpError(err);
    expect(r.statusCode).toBe(status);
    expect(r.body.error.code).toBe(code);
  });
  it('formats seat message', () => {
    expect(toHttpError(new SeatUnavailableError('A12')).body.error.message).toBe(
      'Seat A12 is not available',
    );
  });
  it('hides unknown errors as 500', () => {
    const r = toHttpError(new Error('secret detail'));
    expect(r.statusCode).toBe(500);
    expect(r.body.error.message).not.toContain('secret');
  });
  it('maps a ZodError to a 400 VALIDATION_ERROR', () => {
    const schema = z.object({ seatId: z.string().min(1) });
    const result = schema.safeParse({ seatId: '' });
    expect(result.success).toBe(false);
    if (result.success) return;
    const r = toHttpError(result.error);
    expect(r.statusCode).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('http helpers', () => {
  it('json serializes body', () => {
    const r = json(201, { a: 1 });
    expect(r.statusCode).toBe(201);
    expect(JSON.parse(r.body)).toEqual({ a: 1 });
    expect(r.headers['content-type']).toBe('application/json');
  });
  it('errorResponse uses mapper', () => {
    expect(errorResponse(new NotFoundError('n')).statusCode).toBe(404);
  });
});

describe('getHeader', () => {
  it('finds a header case-insensitively', () => {
    expect(getHeader({ 'X-User-Id': 'u1' }, 'x-user-id')).toBe('u1');
  });
  it('returns undefined when missing or headers absent', () => {
    expect(getHeader({}, 'x-user-id')).toBeUndefined();
    expect(getHeader(undefined, 'x-user-id')).toBeUndefined();
  });
});
