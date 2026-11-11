process.env.TABLE_NAME ??= 'SeatBooking';
process.env.IDEMPOTENCY_TABLE_NAME ??= 'SeatBookingIdempotency';
process.env.HOLD_TTL_SECONDS ??= '300';
process.env.AWS_REGION ??= 'local';
process.env.AWS_ACCESS_KEY_ID ??= 'local';
process.env.AWS_SECRET_ACCESS_KEY ??= 'local';
process.env.DYNAMODB_ENDPOINT ??= 'http://localhost:8010';
process.env.WORKFLOW_STATE_MACHINE_ARN ??=
  'arn:aws:states:ap-south-1:000000000000:stateMachine:HoldLifecycle';
process.env.KAFKA_TOPIC ??= 'booking-events';
process.env.KAFKA_BROKERS ??= 'localhost:19092';
process.env.KAFKAJS_NO_PARTITIONER_WARNING ??= '1';
