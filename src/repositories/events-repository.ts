import { BatchWriteCommand, DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { EventEntity, SeatEntity } from '../domain/types';
import { eventKey, seatKey, seatSkPrefix } from './keys';

const BATCH_SIZE = 25;

export class EventsRepository {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async createEvent(event: EventEntity, seatIds: string[]): Promise<void> {
    const items = [
      { ...eventKey(event.eventId), ...event },
      ...seatIds.map((seatId) => ({
        ...seatKey(event.eventId, seatId),
        eventId: event.eventId,
        seatId,
        status: 'AVAILABLE' as const,
        version: 0,
      })),
    ];

    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const chunk = items.slice(i, i + BATCH_SIZE);
      await this.doc.send(
        new BatchWriteCommand({
          RequestItems: { [this.tableName]: chunk.map((item) => ({ PutRequest: { Item: item } })) },
        }),
      );
    }
  }

  async getEvent(eventId: string): Promise<EventEntity | undefined> {
    const result = await this.doc.send(
      new GetCommand({ TableName: this.tableName, Key: eventKey(eventId) }),
    );
    return result.Item as EventEntity | undefined;
  }

  async listSeats(eventId: string): Promise<SeatEntity[]> {
    const result = await this.doc.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
        ExpressionAttributeValues: { ':pk': eventKey(eventId).PK, ':skPrefix': seatSkPrefix },
      }),
    );
    return (result.Items ?? []) as SeatEntity[];
  }
}
