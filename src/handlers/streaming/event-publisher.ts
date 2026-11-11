import type { DynamoDBStreamEvent } from 'aws-lambda';
import { Producer } from 'kafkajs';
import { loadConfig } from '../../shared/config';
import { createProducer } from '../../clients/kafka-client';
import { mapHoldStreamRecordToEvent } from '../../events/map-hold-change';
import { EventEnvelope } from '../../events/types';

const config = loadConfig();

let producer: Producer | undefined;
let connected: Promise<void> | undefined;

async function getConnectedProducer(): Promise<Producer> {
  if (!producer) producer = createProducer(config);
  connected ??= producer.connect();
  await connected;
  return producer;
}

export async function publishEvent(event: EventEnvelope): Promise<void> {
  const client = await getConnectedProducer();
  await client.send({
    topic: config.kafkaTopic,
    messages: [{ key: `${event.data.showId}#${event.data.seatId}`, value: JSON.stringify(event) }],
  });
}

export const handler = async (event: DynamoDBStreamEvent): Promise<void> => {
  for (const record of event.Records) {
    const domainEvent = mapHoldStreamRecordToEvent(record);
    if (domainEvent) await publishEvent(domainEvent);
  }
};
