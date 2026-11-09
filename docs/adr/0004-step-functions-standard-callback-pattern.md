# 4. Step Functions Standard, with the task-token callback pattern

Date: 2026-11-09

## Status

Accepted

## Context

A hold's lifecycle can take minutes (the hold TTL) and ends in one of several ways: the user
confirms (pays), the user releases it early, the payment is declined, or nothing happens and it
times out. Something needs to track which outcome occurred and apply exactly one terminal
transition, without the API Lambdas themselves blocking on a wait.

Step Functions offers two workflow types and, separately, a task-token (`waitForTaskToken`)
integration pattern.

## Decision

Use a **Standard** workflow, with its first state (`StoreTaskTokenAndWait`) using the task-token
callback pattern instead of polling:

- **Standard over Express.** Standard executions are durable and individually visible in the
  console with full history per execution — useful for debugging a stuck or unexpected hold, and
  billed per state transition rather than per invocation duration, which suits a workflow that is
  mostly *waiting* for up to several minutes. Express is priced for high-volume, short-duration
  workflows and only keeps execution history in CloudWatch Logs, not the console.
- **Callback over polling.** `StoreTaskTokenAndWait` saves a task token on the Hold item and
  pauses the execution. The confirm and release APIs resume it directly with
  `SendTaskSuccess`/`SendTaskFailure`, and a `TimeoutSeconds` equal to the hold TTL resumes it
  automatically with `States.Timeout` if nothing calls back. No Lambda polls the table waiting for
  a status change, and the hold's clock is expressed once as a native Step Functions timeout, not
  as application code.
- **One execution per hold.** The execution name is the `holdId`, so starting an execution twice
  for the same hold (a retried API call) is naturally idempotent.

## Consequences

The confirm and release APIs are now conceptually just "signal the task token and return" rather
than owning the seat/booking transition directly — the actual DynamoDB write happens in whichever
Lambda the state machine invokes next (`ConfirmBooking`, `ExpireHold`, `ReleaseHold`), which is why
those endpoints return `202`/`200` describing a transition in progress rather than its final
result. Debugging a hold means reading its Step Functions execution history, not just its item in
DynamoDB.
