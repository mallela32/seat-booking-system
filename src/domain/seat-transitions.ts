import { SeatEntity } from './types';

/**
 * Lazy expiry: a HELD seat whose hold has passed its expiry time is treated
 * as available, so a stuck workflow can never lock a seat forever.
 */
export function isSeatAvailableForHold(seat: Pick<SeatEntity, 'status' | 'holdExpiresAt'>, now: Date): boolean {
  if (seat.status === 'AVAILABLE') return true;
  if (seat.status === 'HELD' && seat.holdExpiresAt !== undefined) {
    return new Date(seat.holdExpiresAt).getTime() < now.getTime();
  }
  return false;
}

export function isHeldByHold(seat: Pick<SeatEntity, 'status' | 'holdId'>, holdId: string): boolean {
  return seat.status === 'HELD' && seat.holdId === holdId;
}

export interface ConditionExpression {
  expression: string;
  values: Record<string, unknown>;
}

/** Condition for AVAILABLE -> HELD, including the lazy-expiry case. */
export function holdCondition(now: Date): ConditionExpression {
  return {
    expression:
      '(#status = :available) OR (#status = :held AND holdExpiresAt < :now)',
    values: { ':available': 'AVAILABLE', ':held': 'HELD', ':now': now.toISOString() },
  };
}

/** Condition for HELD -> BOOKED, or HELD -> AVAILABLE (expire/release/payment failed). */
export function heldByHoldCondition(holdId: string): ConditionExpression {
  return {
    expression: '#status = :held AND holdId = :holdId',
    values: { ':held': 'HELD', ':holdId': holdId },
  };
}
