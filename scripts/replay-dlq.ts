import { DeleteMessageCommand, ReceiveMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { Kafka } from 'kafkajs';

/**
 * Lambda's on-failure destination for a Kafka event source mapping sends batch *metadata*
 * (topic, partition, offset range), not the original message bodies — the SQS message itself
 * never contains the record payload. This script re-reads the original messages from the
 * source topic by offset and republishes them, giving the consumer another chance.
 * TODO(owner): confirm this payload shape against the AWS documentation for the exact Lambda
 * runtime version in use before relying on it against a real DLQ.
 */
interface KafkaFailureBatchInfo {
  topic: string;
  partition: number;
  startSequenceNumber?: string;
  endSequenceNumber?: string;
}

interface FailureDestinationMessage {
  KafkaBatchInfo: KafkaFailureBatchInfo;
}

async function main(): Promise<void> {
  const queueUrl = process.env.DLQ_URL;
  if (!queueUrl) throw new Error('DLQ_URL is required');
  const brokers = (process.env.KAFKA_BROKERS ?? 'localhost:19092').split(',').map((b) => b.trim());
  const topic = process.env.KAFKA_TOPIC ?? 'booking-events';

  const sqs = new SQSClient({});
  const kafka = new Kafka({ brokers, clientId: 'seat-booking-system-replay' });
  const producer = kafka.producer();
  const consumer = kafka.consumer({ groupId: `replay-dlq-${Date.now()}` });
  await producer.connect();
  await consumer.connect();

  try {
    const { Messages } = await sqs.send(
      new ReceiveMessageCommand({ QueueUrl: queueUrl, MaxNumberOfMessages: 10, WaitTimeSeconds: 2 }),
    );

    for (const message of Messages ?? []) {
      if (!message.Body || !message.ReceiptHandle) continue;
      const { KafkaBatchInfo } = JSON.parse(message.Body) as FailureDestinationMessage;

      await consumer.subscribe({ topics: [KafkaBatchInfo.topic], fromBeginning: true });
      const startOffset = KafkaBatchInfo.startSequenceNumber ?? '0';

      await new Promise<void>((resolve) => {
        consumer
          .run({
            eachMessage: async ({ message: original }) => {
              await producer.send({ topic, messages: [{ key: original.key, value: original.value }] });
              resolve();
            },
          })
          .catch(() => resolve());
        void consumer.seek({ topic: KafkaBatchInfo.topic, partition: KafkaBatchInfo.partition, offset: startOffset });
      });

      await sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: message.ReceiptHandle }));
      console.log(`Replayed DLQ message for ${KafkaBatchInfo.topic}:${KafkaBatchInfo.partition}@${startOffset}`);
    }
  } finally {
    await producer.disconnect();
    await consumer.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
