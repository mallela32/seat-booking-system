# Data model

Single DynamoDB table `SeatBooking`. Partition key `PK`, sort key `SK`. On-demand billing,
point-in-time recovery enabled, streams enabled (`NEW_AND_OLD_IMAGES`), TTL attribute `ttl`
(used by Processed event items below, which the Kafka consumer writes to deduplicate at-least-once
delivery; see ADR 0009).

## Items

| Entity | PK | SK | Attributes |
|---|---|---|---|
| Event | `EVENT#{eventId}` | `META` | `eventId`, `name`, `venue`, `startsAt`, `totalSeats` |
| Seat | `EVENT#{eventId}` | `SEAT#{seatId}` | `eventId`, `seatId`, `status` (`AVAILABLE`\|`HELD`\|`BOOKED`), `holdId?`, `heldBy?`, `holdExpiresAt?`, `bookingId?`, `version` |
| Hold | `HOLD#{holdId}` | `META` | `holdId`, `eventId`, `seatId`, `userId`, `status` (`ACTIVE`\|`CONFIRMING`\|`CONFIRMED`\|`EXPIRED`\|`RELEASED`\|`PAYMENT_FAILED`), `expiresAt`, `createdAt`, `executionArn?`, `taskToken?`, `bookingId?`, `paymentId?` |
| Booking | `BOOKING#{bookingId}` | `META` | `bookingId`, `holdId`, `eventId`, `seatId`, `userId`, `paymentId`, `createdAt`, `GSI1PK`, `GSI1SK` |
| Processed event (consumer dedup) | `PROCESSED#{eventId}` | `META` | `processedAt`, `ttl` (7 days) |

A separate table, `SeatBookingIdempotency`, backs the `Idempotency-Key` support on
`POST .../hold` (see ADR 0002 and 0003 for why entities share one table but idempotency records
don't: the idempotency table has its own TTL-driven lifecycle managed by AWS Lambda Powertools,
unrelated to the domain data).

## GSI1 — a user's bookings

`GSI1PK = USER#{userId}`, `GSI1SK = BOOKING#{createdAt}`, set on Booking items only. Backs
`GET /users/me/bookings` with a single `Query`, newest-first if read with `ScanIndexForward: false`
(not yet needed since Phase 1 doesn't paginate).

## Seat state transitions

See ADR 0003 for the conditional-write details. In short: `AVAILABLE -> HELD`, `HELD -> BOOKED`,
and `HELD -> AVAILABLE` (release/expire/payment-failed) are each a single conditional
`TransactWriteItems` call across the Seat item and the related Hold/Booking item, so they succeed
or fail together.

## Hold status transitions (driven by the hold lifecycle workflow)

`ACTIVE -> CONFIRMING` is a single conditional `Update` on the Hold item alone (condition:
`status = ACTIVE`), done by `POST .../confirm` before it charges the mock payment. The remaining
transitions (`-> CONFIRMED`, `-> EXPIRED`, `-> RELEASED`, `-> PAYMENT_FAILED`) happen as the
second item in the same `TransactWriteItems` call as their corresponding seat transition above,
driven by the Step Functions workflow described in `docs/architecture.md` and ADR 0004. The
`-> CONFIRMED` transition also stamps `bookingId`/`paymentId` onto the Hold item, so the
`EventPublisher` Lambda (ADR 0007) can build a complete `BookingConfirmed` event straight from
the stream record, without a second read.
