import { Kafka } from 'kafkajs';

async function main(): Promise<void> {
  const brokers = (process.env.KAFKA_BROKERS ?? 'localhost:19092').split(',').map((b) => b.trim());
  const topic = process.env.KAFKA_TOPIC ?? 'booking-events';

  const admin = new Kafka({ brokers, clientId: 'seat-booking-system-admin' }).admin();
  await admin.connect();
  try {
    const created = await admin.createTopics({ topics: [{ topic, numPartitions: 6, replicationFactor: 1 }] });
    console.log(created ? `Created topic ${topic}` : `Topic ${topic} already exists`);
  } finally {
    await admin.disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
