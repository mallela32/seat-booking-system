# 3. Conditional writes for concurrency control

Date: 2026-11-08

## Status

Accepted

## Context

Many users can try to hold the same seat at the same moment. The system must guarantee that at
most one of them succeeds, without relying on an external lock (which would add latency and a
new failure mode) or on application-level mutexes (which don't work across concurrent Lambda
invocations).

## Decision

Every seat state transition is a single DynamoDB `Update`, inside a `TransactWriteItems` call,
guarded by a `ConditionExpression` that encodes the only states the transition is valid from:

- `AVAILABLE -> HELD`: `status = AVAILABLE OR (status = HELD AND holdExpiresAt < now)` — the
  second clause is the lazy-expiry case, so a hold that has timed out doesn't block a new one
  even before the Step Functions workflow (Phase 2) gets around to expiring it.
- `HELD -> BOOKED` / `HELD -> AVAILABLE`: `status = HELD AND holdId = :holdId` — only the holder
  of record can confirm or release/expire the seat.

DynamoDB evaluates the condition against the current committed item and only applies the write
if it still holds; otherwise the whole transaction is cancelled with no side effects. The
repository layer (`SeatsRepository`) catches `TransactionCanceledException` and maps it to a
`SeatUnavailableError` (409), never a generic error. The condition-building logic itself lives in
pure functions (`src/domain/seat-transitions.ts`) so it's unit-testable without touching AWS, and
`test/integration/concurrency.test.ts` exercises it against a real local DynamoDB table with 200
concurrent hold attempts on the same seat.

## Consequences

Correctness never depends on request timing, retries, or how many Lambda instances are running
concurrently — the database is the single point of truth for who holds a seat. The cost is that
every transition has to be expressed as a condition DynamoDB can evaluate server-side, which is
less flexible than checking state in application code first.
