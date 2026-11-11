# Architecture

## Overview

```
Client (curl / Postman)
   │  REST
   ▼
API Gateway (REST API)
   │
   ▼
API Lambdas ──────────────► DynamoDB (single table: SeatBooking)
   │  StartExecution /
   │  SendTaskSuccess/Failure
   ▼
Step Functions (HoldLifecycle, Standard)
   │
   ├─► ConfirmBooking Lambda   (payment succeeded)
   ├─► ExpireHold Lambda       (States.Timeout — hold TTL elapsed)
   └─► ReleaseHold Lambda      (user released, or payment declined)

DynamoDB Streams (Hold item changes)
   │
   ▼
EventPublisher Lambda ──────────────► Kafka topic: booking-events
                                            │
                                            ▼
                                  NotificationConsumer Lambda
                                       (idempotent; logs a line per notification)
```

`StreamingStack` (VPC, MSK, the publisher/consumer Lambdas and their event source mappings) is
defined but not deployed — see the TODO at the top of `lib/streaming-stack.ts`. Locally, the same
publisher/consumer code runs against Redpanda via `docker-compose.yml`.

## Request flows

### Holding a seat

1. `POST /events/{eventId}/seats/{seatId}/hold` validates the request and transitions the seat
   `AVAILABLE -> HELD` with a conditional `TransactWriteItems` call (ADR 0003), creating the Hold
   item in the same transaction.
2. On success, the handler starts a Step Functions execution named after the `holdId` (so a
   retried hold request can never start two executions for the same hold). Starting the
   execution is best-effort (ADR 0005) — the seat is already held regardless of whether this
   succeeds.
3. The state machine's first state, `StoreTaskTokenAndWait`, invokes `StoreTaskToken`, which
   saves the execution's task token onto the Hold item, then pauses.

### Confirming (paying for) a hold

1. `POST /holds/{holdId}/confirm` validates ownership and that the hold is `ACTIVE` and has a
   stored task token, then transitions the hold to `CONFIRMING`.
2. It charges the mock payment gateway.
   - On decline, it calls `SendTaskFailure(error="PaymentFailed")`, which resumes the state
     machine into `ReleaseHoldPaymentFailed`.
   - On success, it calls `SendTaskSuccess` with the payment ID, which resumes the state machine
     into `ConfirmBooking`. If this particular call loses the race with the hold's own timeout
     (ADR 0006), the payment is refunded and the caller gets `410 HOLD_EXPIRED` instead.
3. The response is `202` — the API has signalled the workflow, not necessarily finished it. The
   client polls `GET /holds/{holdId}` for the final `CONFIRMED` or `PAYMENT_FAILED` state.

### Releasing a hold early

1. `DELETE /holds/{holdId}` validates ownership, then calls
   `SendTaskFailure(error="UserReleased")`, resuming the state machine into
   `ReleaseHoldUserReleased`.
2. The actual seat/hold transition to `AVAILABLE`/`RELEASED` happens in that Lambda, not in the
   API handler — the endpoint is a synchronous signal to an asynchronous workflow, matching the
   "synchronous outside, asynchronous inside" principle for the whole system.

### A hold that is never acted on

`StoreTaskTokenAndWait`'s timeout equals the hold's TTL. If nothing calls back in time, Step
Functions resumes the execution itself with `States.Timeout`, which routes to `ExpireHold` —
no polling Lambda is needed to notice an idle hold.

### Publishing and consuming domain events

1. Every Hold item write above lands in the `SeatBooking` table's DynamoDB Stream.
   `EventPublisher` maps the ones that matter (`src/events/map-hold-change.ts`) to a domain
   event — `SeatHeld`, `BookingConfirmed`, `HoldExpired`, `HoldReleased`, or `PaymentFailed` —
   and publishes it to the `booking-events` Kafka topic, keyed by `{showId}#{seatId}` (ADR 0008).
   Nothing calls Kafka directly from the API or workflow Lambdas (ADR 0007).
2. `NotificationConsumer` reads from that topic (via a Kafka event source mapping on AWS, or a
   plain `kafkajs` consumer in `test/integration/*.test.ts` locally) and "sends" a notification by
   writing a structured log line, after a conditional put of `PROCESSED#{eventId}` to deduplicate
   at-least-once delivery (ADR 0009).
3. A batch either source Lambda can't process after retrying goes to its own SQS queue (ADR
   0010), replayable with `scripts/replay-dlq.ts`.

## Key design decisions

See the ADRs for the reasoning behind each of these:

- Single-table DynamoDB design (ADR 0002).
- Conditional writes for concurrency control (ADR 0003).
- Step Functions Standard with the task-token callback pattern (ADR 0004).
- Lazy expiry kept as defense in depth, independent of the workflow (ADR 0005).
- The payment-succeeded-but-timed-out race (ADR 0006).
- DynamoDB Streams as the transactional outbox (ADR 0007).
- Kafka message key choice (ADR 0008).
- At-least-once delivery with idempotent consumers (ADR 0009).
- SQS as the on-failure destination for both event sources (ADR 0010).
