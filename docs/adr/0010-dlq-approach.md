# 10. SQS as the on-failure destination for both event sources

Date: 2026-11-11

## Status

Accepted

## Context

Section 8 of the plan asked us to verify, against current AWS documentation, whether Lambda
event source mappings for Kafka support an on-failure destination before assuming so — otherwise
we'd need a separate dead-letter Kafka topic instead.

Per the AWS Lambda documentation on [capturing discarded batches for Amazon MSK and self-managed
Apache Kafka event sources](https://docs.aws.amazon.com/lambda/latest/dg/kafka-on-failure.html),
Kafka event source mappings (both MSK and self-managed) do support an on-failure destination,
with a worked example sending discarded batches to an SQS queue. AWS also added support for using
a Kafka topic itself as that destination (announced November 2025), but that's a newer option we
don't need here.

## Decision

Both event sources use an SQS queue as their on-failure destination, exactly the mechanism the
docs describe, rather than inventing a dead-letter Kafka topic:

- `EventPublisher`'s `DynamoEventSource` (DynamoDB Streams) sends batches that exhaust their
  retries to `PublisherDlq`, with `bisectBatchOnError` so one bad record in a batch doesn't poison
  the rest of it.
- `NotificationConsumer`'s `ManagedKafkaEventSource` (MSK) sends batches that exhaust their
  retries to `ConsumerDlq`.

The destination payload for a stream-based source carries batch *metadata* (topic, partition,
offset range for Kafka; shard and sequence numbers for DynamoDB Streams), not the original record
bodies. `scripts/replay-dlq.ts` reads that metadata from the queue and re-reads the actual
messages from the source topic by offset before republishing them — see the comment at the top of
that script, and the TODO there to reconfirm the exact payload shape against the Lambda runtime
version actually deployed, since this script has only been written, not run against a real queue.

## Consequences

Both DLQs are plain SQS queues, which are what every other AWS integration in this project
already knows how to read, alarm on (Phase 4: "DLQ messages visible > 0"), and process. The
tradeoff is the replay script's extra round trip back to the source topic, rather than being able
to republish a failure message's body directly.
