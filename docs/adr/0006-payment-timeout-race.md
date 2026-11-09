# 6. The payment-succeeded-but-timed-out race

Date: 2026-11-09

## Status

Accepted

## Context

The confirm API charges the mock payment gateway, then calls `SendTaskSuccess` to resume the
workflow. Step Functions guarantees that a `waitForTaskToken` state resolves exactly once, via
whichever of `SendTaskSuccess`, `SendTaskFailure`, or its own `States.Timeout` wins — so if the
hold's TTL elapses in the narrow window between the payment succeeding and `SendTaskSuccess`
being called, the timeout can win that race. The call returns a `TaskTimedOut` error, but the
money has already been charged.

## Decision

The confirm handler (`src/handlers/api/confirm-hold.ts`) treats a `TaskTimedOut` error from
`SendTaskSuccess` as its own case, distinct from every other error: it calls the mock payment
refund for the charge it just made, then raises `HoldExpiredError` (`410 HOLD_EXPIRED`) to the
caller — the same response they would have gotten for confirming an already-expired hold. The
`ExpireHold` Lambda (invoked by the state machine's own `States.Timeout` catch) independently
performs the seat/hold transition to `EXPIRED`; the confirm handler does not attempt that
transition itself; it only reverses the side effect it owns (the payment).

## Consequences

The caller sees a clean `410` and the charge is reversed, with no special-cased retry logic
needed — "payment refunded, hold expired" is just the `HoldExpiredError` path with an extra
refund call. This relies on the mock payment gateway's refund being safe to call unconditionally
(the real decision to transition the hold is still owned entirely by the workflow, not by this
handler), which holds for the mock and would need re-examining against a real payment provider's
idempotency guarantees before this is deployed against one.
