# 9. At-least-once delivery with idempotent consumers, not exactly-once

Date: 2026-11-11

## Status

Accepted

## Context

Every piece of this pipeline can redeliver a message: a DynamoDB Streams batch can be retried
after a partial failure, the `EventPublisher` Lambda can retry a publish that actually succeeded
but whose acknowledgement was lost, and the Kafka consumer's own offset commits can replay a
batch after a crash. Exactly-once delivery across a stream → Lambda → Kafka → Lambda pipeline
would need distributed transactions this system doesn't have (and Kafka's own exactly-once
semantics only cover producer-to-broker, not this whole chain).

## Decision

Accept at-least-once delivery everywhere, and make every step of the chain safe to run twice:

- **Deterministic event IDs** (`src/events/event-id.ts`, ADR 0007): hashing the item key, new
  status, and the stream record's own `ApproximateCreationDateTime` means the same underlying
  change always produces the same `eventId`, even if `EventPublisher` is invoked on the same
  record more than once.
- **Idempotent consumption**: `NotificationConsumer` does a conditional put of
  `PROCESSED#{eventId}` before "sending" a notification (`ProcessedEventsRepository`). A repeat
  delivery of the same event hits the condition failure, is logged as a no-op, and nothing is
  sent twice. `test/integration/kafka-dedup.test.ts` publishes the same message twice against a
  real local Redpanda and asserts exactly one of the two deliveries is treated as new.
- **Idempotent seat/hold transitions**: already true from Phase 1 (conditional writes) — a
  retried `ConfirmBooking`/`ExpireHold`/`ReleaseHold` invocation just fails its condition the
  second time, which is caught and ignored where that matters (ADR 0006).

## Consequences

Nothing in this pipeline needs a distributed transaction or an exactly-once Kafka configuration.
The cost is a small amount of extra state (the `PROCESSED#{eventId}` items, TTL'd after 7 days)
and that every new event type and every new consumer must keep following the same "dedupe before
acting" pattern — it isn't automatic, it's a convention this ADR documents.
