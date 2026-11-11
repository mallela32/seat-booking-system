# 8. Kafka message key: `{eventId}#{seatId}`

Date: 2026-11-11

## Status

Accepted

## Context

The `booking-events` topic has 6 partitions. Kafka only guarantees ordering within a partition,
and the message key determines which partition a message lands on (same key → same partition,
by default hash-partitioned). The key choice has to balance two things that pull in opposite
directions: events about the same seat must stay ordered relative to each other, but load for one
popular show shouldn't all land on a single partition.

## Decision

The message key is `{eventId}#{seatId}` — `eventId` here being the show's ID (the `EventEntity`
in `docs/data-model.md`, called `showId` inside the event payload to avoid confusion with the
envelope's own `eventId`), not the domain event's own ID. All events for one seat (`SeatHeld`,
then later `BookingConfirmed`/`HoldExpired`/`HoldReleased`/`PaymentFailed`) share a key and so are
strictly ordered in the same partition — a consumer processing them in order never sees, say, a
`BookingConfirmed` before the `SeatHeld` that held it. Different seats of the same show hash to
different partitions (in expectation), so a single popular show's traffic still spreads across all
6 partitions instead of overloading one.

## Consequences

Ordering is only guaranteed per seat, never globally across a show or across shows — which is all
this system actually needs, since every workflow (hold → confirm/expire/release) is scoped to one
seat. If partition count ever needs to grow, re-keying isn't required; it's purely a hashing
concern, not a correctness one.
