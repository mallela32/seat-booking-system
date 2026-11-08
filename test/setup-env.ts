process.env.TABLE_NAME ??= 'SeatBooking';
process.env.IDEMPOTENCY_TABLE_NAME ??= 'SeatBookingIdempotency';
process.env.HOLD_TTL_SECONDS ??= '300';
process.env.AWS_REGION ??= 'local';
process.env.AWS_ACCESS_KEY_ID ??= 'local';
process.env.AWS_SECRET_ACCESS_KEY ??= 'local';
process.env.DYNAMODB_ENDPOINT ??= 'http://localhost:8010';
