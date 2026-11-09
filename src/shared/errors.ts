import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, 'VALIDATION_ERROR', message);
  }
}
export class UnauthorizedError extends AppError {
  constructor(message = 'Missing x-user-id header') {
    super(401, 'UNAUTHORIZED', message);
  }
}
export class ForbiddenError extends AppError {
  constructor(message = 'Not allowed') {
    super(403, 'FORBIDDEN', message);
  }
}
export class NotFoundError extends AppError {
  constructor(message: string) {
    super(404, 'NOT_FOUND', message);
  }
}
export class SeatUnavailableError extends AppError {
  constructor(seatId: string) {
    super(409, 'SEAT_UNAVAILABLE', `Seat ${seatId} is not available`);
  }
}
export class HoldExpiredError extends AppError {
  constructor(message = 'Hold has expired') {
    super(410, 'HOLD_EXPIRED', message);
  }
}
export class HoldNotActiveError extends AppError {
  constructor(holdId: string) {
    super(409, 'HOLD_NOT_ACTIVE', `Hold ${holdId} is not active`);
  }
}
export class HoldNotReadyError extends AppError {
  constructor(holdId: string) {
    super(409, 'HOLD_NOT_READY', `Hold ${holdId} is not ready yet, retry shortly`);
  }
}

export interface ErrorBody {
  error: { code: string; message: string };
}

export function toHttpError(err: unknown): { statusCode: number; body: ErrorBody } {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      body: { error: { code: err.code, message: err.message } },
    };
  }
  if (err instanceof ZodError) {
    return {
      statusCode: 400,
      body: { error: { code: 'VALIDATION_ERROR', message: err.issues[0]?.message ?? 'Invalid request' } },
    };
  }
  return {
    statusCode: 500,
    body: { error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
  };
}
