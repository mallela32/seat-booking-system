import { DynamoDBDocumentClient, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { BookingEntity } from '../domain/types';
import { bookingKey, userBookingsGsiPk } from './keys';

export class BookingsRepository {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async getBooking(bookingId: string): Promise<BookingEntity | undefined> {
    const result = await this.doc.send(
      new GetCommand({ TableName: this.tableName, Key: bookingKey(bookingId) }),
    );
    return result.Item as BookingEntity | undefined;
  }

  async listBookingsByUser(userId: string): Promise<BookingEntity[]> {
    const result = await this.doc.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk',
        ExpressionAttributeValues: { ':pk': userBookingsGsiPk(userId) },
      }),
    );
    return (result.Items ?? []) as BookingEntity[];
  }
}
