import type { MSKEvent, MSKRecord } from 'aws-lambda';
import { loadConfig } from '../../shared/config';
import { docClient } from '../../repositories/dynamo-client';
import { ProcessedEventsRepository } from '../../repositories/processed-events-repository';
import { parseEventEnvelope } from '../../events/schemas';

const config = loadConfig();
const processedEventsRepository = new ProcessedEventsRepository(docClient, config.tableName);

/**
 * Processes one already-decoded Kafka message. Returns `true` if this was the first delivery
 * (a notification was "sent"), `false` if it was a duplicate delivery that was skipped.
 */
export async function processMessage(rawValue: string): Promise<boolean> {
  const event = parseEventEnvelope(JSON.parse(rawValue));
  const isNew = await processedEventsRepository.markProcessed(event.eventId);
  if (isNew) {
    console.log('notification', JSON.stringify({ type: event.type, correlationId: event.correlationId, data: event.data }));
  }
  return isNew;
}

function decode(record: MSKRecord): string {
  return Buffer.from(record.value, 'base64').toString('utf8');
}

export const handler = async (event: MSKEvent): Promise<void> => {
  for (const records of Object.values(event.records)) {
    for (const record of records) {
      await processMessage(decode(record));
    }
  }
};
