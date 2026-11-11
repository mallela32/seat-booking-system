# 7. DynamoDB Streams as the transactional outbox

Date: 2026-11-11

## Status

Accepted

## Context

Publishing a domain event (`SeatHeld`, `BookingConfirmed`, ...) and writing the state change that
caused it need to happen atomically from an outside observer's point of view: a seat transition
must never commit without its event eventually reaching Kafka, and an event must never be
published for a write that didn't actually happen. Publishing to Kafka directly from inside the
same handler that writes to DynamoDB (`hold-seat`, `confirm-booking`, ...) can't give that
guarantee — the DynamoDB write can succeed and the Kafka publish can still fail independently.

## Decision

Nothing in the API or workflow Lambdas publishes to Kafka directly. Every domain event is instead
derived from DynamoDB Streams: the `EventPublisher` Lambda is wired to the `SeatBooking` table's
stream, and `src/events/map-hold-change.ts` maps each Hold item change it sees to the event it
represents (or to nothing, for changes that aren't in the event list — see ADR 0004's status
machine). DynamoDB Streams only deliver a record after the write has actually committed, so this
makes the stream an outbox for free: there's no separate outbox table to write to and keep in sync,
and no write can ever produce an event without having happened.

## Consequences

Event delivery is decoupled from request latency — a slow or temporarily unavailable Kafka cluster
never blocks `POST .../hold` or `POST .../confirm`, it only delays when the stream's Lambda catches
up (with retries and a DLQ, ADR 0010). The trade-off is that publishing is at-least-once and
slightly delayed relative to the write (stream delivery is near-real-time, not synchronous), which
is why every event carries a deterministic ID and every consumer is idempotent (ADR 0009).
