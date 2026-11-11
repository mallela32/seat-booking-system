import { createHash } from 'crypto';

/**
 * Deterministic event ID: a hash of the item key, the new status, and the update timestamp.
 * If the DynamoDB stream delivers the same change twice, the same ID comes out both times,
 * which is what lets consumers deduplicate (ADR 0009).
 */
export function computeEventId(itemKey: string, status: string, updatedAtMs: number): string {
  return createHash('sha256').update(`${itemKey}|${status}|${updatedAtMs}`).digest('hex');
}
