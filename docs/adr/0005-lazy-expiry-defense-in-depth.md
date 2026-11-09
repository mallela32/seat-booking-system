# 5. Lazy expiry as defense in depth, independent of the workflow

Date: 2026-11-09

## Status

Accepted

## Context

Phase 2 gives every hold an authoritative timeout: the `StoreTaskTokenAndWait` state's
`TimeoutSeconds` (ADR 0004), which fires `ExpireHold` on schedule. That alone would be enough in
the common case, but it introduces a new single point of failure: if the hold-seat Lambda fails
to start the execution (lost network call, Step Functions outage, a bug), or the execution itself
fails before reaching the wait state, no timeout is ever armed for that hold.

## Decision

Keep the lazy-expiry check from Phase 1 (ADR 0003) exactly as it is: a `HELD` seat whose
`holdExpiresAt` has passed is still treated as `AVAILABLE` by the next `holdSeat` conditional
write, regardless of whether a Step Functions execution exists, is still running, or ever started.
Consistent with this, starting the workflow execution is **best-effort** from the hold API's point
of view — `StartExecutionCommand` failures are logged and swallowed, not thrown back to the
caller (see `src/handlers/api/hold-seat.ts`), since the seat is already correctly held in
DynamoDB either way.

## Consequences

A seat can never be locked forever by a missing or broken workflow execution — the worst case is
that a hold's *status* in the Hold item stays `ACTIVE` past its `expiresAt` until something reads
it (the lazy check only updates the Seat item's availability, not the Hold item's own `status`
field, which still shows `ACTIVE` until an `ExpireHold` invocation — real or absent — would set
it). This is an accepted, documented gap: the seat is safe to re-hold immediately, but a stale
Hold item without a corresponding workflow execution will not self-correct its own `status` field.
Phase 4's alarms (Step Functions failed/stalled executions) are the intended way to detect this
case operationally, rather than adding a second expiry mechanism now.
