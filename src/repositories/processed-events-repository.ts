import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';

const PROCESSED_TTL_SECONDS = 7 * 24 * 60 * 60;

/** Backs idempotent Kafka consumption: a conditional put of `PROCESSED#{eventId}`. */
export class ProcessedEventsRepository {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  /** Returns true if this is the first time `eventId` has been seen, false if already processed. */
  async markProcessed(eventId: string): Promise<boolean> {
    const now = Math.floor(Date.now() / 1000);
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: {
            PK: `PROCESSED#${eventId}`,
            SK: 'META',
            processedAt: new Date(now * 1000).toISOString(),
            ttl: now + PROCESSED_TTL_SECONDS,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        }),
      );
      return true;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) return false;
      throw err;
    }
  }
}
