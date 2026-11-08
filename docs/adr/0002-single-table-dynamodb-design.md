# 2. Single-table DynamoDB design

Date: 2026-11-08

## Status

Accepted

## Context

The system has four related entities (Event, Seat, Hold, Booking) and needs a database that
supports strongly consistent conditional writes for the no-double-booking guarantee, plus a
transactional outbox via streams for the later event-publishing phase. A relational database
could model the relationships more directly, but DynamoDB's conditional and transactional writes
map naturally onto the seat state machine, and its streams give us outbox semantics for free.

## Decision

All four entities live in one DynamoDB table (`SeatBooking`) keyed by a generic `PK`/`SK` pair:

| Entity | PK | SK |
|---|---|---|
| Event | `EVENT#{eventId}` | `META` |
| Seat | `EVENT#{eventId}` | `SEAT#{seatId}` |
| Hold | `HOLD#{holdId}` | `META` |
| Booking | `BOOKING#{bookingId}` | `META` |

Seats are stored under their event's partition so "list seats for an event" is a single `Query`.
Holds and bookings get their own partitions, keyed by their own ID, since they're looked up
directly by ID. A GSI (`GSI1`) on `GSI1PK = USER#{userId}` / `GSI1SK = BOOKING#{createdAt}` lets
`GET /users/me/bookings` query a user's bookings without a table scan.

## Consequences

Access patterns have to be designed up front, and ad-hoc queries that weren't planned for are
harder than in a relational schema. In exchange, every read in this API is a single `Get` or
`Query` against one table, and the seat/hold/booking state transitions in ADR 0003 can be
expressed as one atomic `TransactWriteItems` call.
