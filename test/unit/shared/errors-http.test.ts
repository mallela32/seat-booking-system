import {
  ForbiddenError,
  HoldExpiredError,
  NotFoundError,
  SeatUnavailableError,
  UnauthorizedError,
  ValidationError,
  toHttpError,
} from '../../../src/shared/errors';
import { errorResponse, json } from '../../../src/shared/http';

describe('toHttpError', () => {
  it.each([
    [new ValidationError('bad'), 400, 'VALIDATION_ERROR'],
    [new UnauthorizedError(), 401, 'UNAUTHORIZED'],
    [new ForbiddenError(), 403, 'FORBIDDEN'],
    [new NotFoundError('x'), 404, 'NOT_FOUND'],
    [new SeatUnavailableError('A12'), 409, 'SEAT_UNAVAILABLE'],
    [new HoldExpiredError(), 410, 'HOLD_EXPIRED'],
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
