# REST API

All responses are JSON. Errors use one shape:

```json
{ "error": { "code": "SEAT_UNAVAILABLE", "message": "Seat A12 is not available" } }
```

Error codes used so far: `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `NOT_FOUND` (404),
`SEAT_UNAVAILABLE` (409).

`x-user-id` is required on every endpoint below except `POST /events` and
`GET /events/{eventId}/seats`. Missing it returns `401 UNAUTHORIZED`.

This covers the endpoints implemented through Phase 1. `POST /holds/{holdId}/confirm` and
`DELETE /holds/{holdId}` are part of the hold lifecycle workflow and land in Phase 2.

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

## `GET /bookings/{bookingId}`

Requires `x-user-id`. Response `200`: the Booking item. `404 NOT_FOUND` if it doesn't exist.

## `GET /users/me/bookings`

Requires `x-user-id`. Response `200`:

```json
{ "bookings": [{ "bookingId": "b1", "holdId": "h1", "eventId": "e1", "seatId": "A1", "userId": "u1", "paymentId": "p1", "createdAt": "2026-11-08T05:00:00.000Z" }] }
```
