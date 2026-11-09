# REST API

All responses are JSON. Errors use one shape:

```json
{ "error": { "code": "SEAT_UNAVAILABLE", "message": "Seat A12 is not available" } }
```

Error codes used so far: `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `NOT_FOUND` (404),
`SEAT_UNAVAILABLE` (409).

`x-user-id` is required on every endpoint below except `POST /events` and
`GET /events/{eventId}/seats`. Missing it returns `401 UNAUTHORIZED`.

Error codes added in Phase 2: `FORBIDDEN` (403, not the hold's owner), `HOLD_NOT_ACTIVE` (409,
the hold isn't `ACTIVE` and isn't `EXPIRED` either), `HOLD_NOT_READY` (409, the hold's lifecycle
workflow hasn't stored its task token yet — retry shortly).

## `POST /events`

Admin/seed endpoint — creates an event with an explicit list of seat IDs.

Request:

```json
{
  "name": "Opening Night",
  "venue": "Main Hall",
  "startsAt": "2026-12-01T19:00:00Z",
  "seatIds": ["A1", "A2", "A3"]
}
```

`eventId` may be supplied; otherwise one is generated. Response `201`:

```json
{ "eventId": "e1", "name": "Opening Night", "venue": "Main Hall", "startsAt": "2026-12-01T19:00:00Z", "totalSeats": 3 }
```

## `GET /events/{eventId}/seats`

Response `200`:

```json
{ "seats": [{ "eventId": "e1", "seatId": "A1", "status": "AVAILABLE", "version": 0 }] }
```

`404 NOT_FOUND` if the event doesn't exist.

## `POST /events/{eventId}/seats/{seatId}/hold`

Requires `x-user-id`. Accepts an optional `Idempotency-Key` header — repeating the same key
returns the original response without creating a second hold.

Response `201`:

```json
{
  "holdId": "h1",
  "eventId": "e1",
  "seatId": "A1",
  "userId": "u1",
  "status": "ACTIVE",
  "expiresAt": "2026-11-08T05:05:00.000Z",
  "createdAt": "2026-11-08T05:00:00.000Z"
}
```

`404 NOT_FOUND` if the seat doesn't exist. `409 SEAT_UNAVAILABLE` if it's already held (and not
expired) or booked.

## `GET /holds/{holdId}`

Requires `x-user-id`. Response `200`: the Hold item (see `docs/data-model.md`). `404 NOT_FOUND`
if it doesn't exist.

## `POST /holds/{holdId}/confirm`

Requires `x-user-id`. Only the hold's owner may confirm it. Accepts an optional
`Idempotency-Key` header, same semantics as the hold endpoint. Body:

```json
{ "paymentToken": "tok_ok" }
```

`paymentToken = "tok_fail"` simulates a declined payment; any other non-empty value succeeds.
This endpoint signals the hold lifecycle workflow (confirm or decline) and returns before the
workflow has necessarily finished — poll `GET /holds/{holdId}` for the final `CONFIRMED` or
`PAYMENT_FAILED` status. Response `202`:

```json
{ "holdId": "h1", "status": "CONFIRMING", "statusUrl": "/holds/h1" }
```

`403 FORBIDDEN` if the caller isn't the hold's owner. `410 HOLD_EXPIRED` if the hold has already
expired, or if it expires in the moment between the payment succeeding and the workflow being
signalled (ADR 0006) — in that case the mock payment is refunded automatically. `409
HOLD_NOT_ACTIVE` if the hold is in some other terminal state. `409 HOLD_NOT_READY` if the hold's
workflow execution hasn't stored its task token yet (very briefly, right after the hold is
created) — retry.

## `DELETE /holds/{holdId}`

Requires `x-user-id`. Only the hold's owner may release it. Signals the hold lifecycle workflow
to release the seat; the seat transitions to `AVAILABLE` and the hold to `RELEASED`
asynchronously — poll `GET /holds/{holdId}` to confirm. Calling it again on an already-released
hold is a no-op. Response `200`:

```json
{ "holdId": "h1", "status": "ACTIVE" }
```

`403 FORBIDDEN` if the caller isn't the hold's owner. `409 HOLD_NOT_ACTIVE` if the hold is
already confirmed or expired. `409 HOLD_NOT_READY` if the hold's workflow execution hasn't stored
its task token yet — retry.

## `GET /bookings/{bookingId}`

Requires `x-user-id`. Response `200`: the Booking item. `404 NOT_FOUND` if it doesn't exist.

## `GET /users/me/bookings`

Requires `x-user-id`. Response `200`:

```json
{ "bookings": [{ "bookingId": "b1", "holdId": "h1", "eventId": "e1", "seatId": "A1", "userId": "u1", "paymentId": "p1", "createdAt": "2026-11-08T05:00:00.000Z" }] }
```
