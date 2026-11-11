import { TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  TransactWriteCommandInput,
} from '@aws-sdk/lib-dynamodb';
import { BookingEntity, HoldEntity, HoldStatus, SeatEntity } from '../domain/types';
import { heldByHoldCondition, holdCondition } from '../domain/seat-transitions';
import { SeatUnavailableError } from '../shared/errors';
import { bookingKey, holdKey, seatKey, userBookingsGsiPk } from './keys';

export interface HoldSeatInput {
  eventId: string;
  seatId: string;
  userId: string;
  holdId: string;
  holdTtlSeconds: number;
  now?: Date;
}

export interface ConfirmBookingInput {
  eventId: string;
  seatId: string;
  holdId: string;
  bookingId: string;
  userId: string;
  paymentId: string;
  now?: Date;
}

export interface ReleaseSeatInput {
  eventId: string;
  seatId: string;
  holdId: string;
  newHoldStatus: Exclude<HoldStatus, 'ACTIVE' | 'CONFIRMING' | 'CONFIRMED'>;
}

async function runTransaction(
  doc: DynamoDBDocumentClient,
  transactItems: NonNullable<TransactWriteCommandInput['TransactItems']>,
  seatId: string,
): Promise<void> {
  try {
    await doc.send(new TransactWriteCommand({ TransactItems: transactItems }));
  } catch (err) {
    if (err instanceof TransactionCanceledException) {
      throw new SeatUnavailableError(seatId);
    }
    throw err;
  }
}

export class SeatsRepository {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async getSeat(eventId: string, seatId: string): Promise<SeatEntity | undefined> {
    const result = await this.doc.send(
      new GetCommand({ TableName: this.tableName, Key: seatKey(eventId, seatId) }),
    );
    return result.Item as SeatEntity | undefined;
  }

  async holdSeat(input: HoldSeatInput): Promise<HoldEntity> {
    const now = input.now ?? new Date();
    const expiresAt = new Date(now.getTime() + input.holdTtlSeconds * 1000).toISOString();
    const condition = holdCondition(now);

    const hold: HoldEntity = {
      holdId: input.holdId,
      eventId: input.eventId,
      seatId: input.seatId,
      userId: input.userId,
      status: 'ACTIVE',
      expiresAt,
      createdAt: now.toISOString(),
    };

    await runTransaction(
      this.doc,
      [
        {
          Update: {
            TableName: this.tableName,
            Key: seatKey(input.eventId, input.seatId),
            UpdateExpression:
              'SET #status = :held, holdId = :holdId, heldBy = :userId, holdExpiresAt = :expiresAt, version = if_not_exists(version, :zero) + :one',
            ConditionExpression: condition.expression,
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: {
              ...condition.values,
              ':held': 'HELD',
              ':holdId': input.holdId,
              ':userId': input.userId,
              ':expiresAt': expiresAt,
              ':zero': 0,
              ':one': 1,
            },
          },
        },
        {
          Put: {
            TableName: this.tableName,
            Item: { ...holdKey(input.holdId), ...hold },
            ConditionExpression: 'attribute_not_exists(PK)',
          },
        },
      ],
      input.seatId,
    );

    return hold;
  }

  async confirmBooking(input: ConfirmBookingInput): Promise<BookingEntity> {
    const now = input.now ?? new Date();
    const condition = heldByHoldCondition(input.holdId);

    const booking: BookingEntity = {
      bookingId: input.bookingId,
      holdId: input.holdId,
      eventId: input.eventId,
      seatId: input.seatId,
      userId: input.userId,
      paymentId: input.paymentId,
      createdAt: now.toISOString(),
    };

    await runTransaction(
      this.doc,
      [
        {
          Update: {
            TableName: this.tableName,
            Key: seatKey(input.eventId, input.seatId),
            UpdateExpression:
              'SET #status = :booked, bookingId = :bookingId, version = version + :one REMOVE holdId, heldBy, holdExpiresAt',
            ConditionExpression: condition.expression,
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: {
              ...condition.values,
              ':booked': 'BOOKED',
              ':bookingId': input.bookingId,
              ':one': 1,
            },
          },
        },
        {
          Put: {
            TableName: this.tableName,
            Item: {
              ...bookingKey(input.bookingId),
              ...booking,
              GSI1PK: userBookingsGsiPk(input.userId),
              GSI1SK: `BOOKING#${booking.createdAt}`,
            },
          },
        },
        {
          Update: {
            TableName: this.tableName,
            Key: holdKey(input.holdId),
            UpdateExpression: 'SET #status = :confirmed, bookingId = :bookingId, paymentId = :paymentId',
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: {
              ':confirmed': 'CONFIRMED',
              ':bookingId': input.bookingId,
              ':paymentId': input.paymentId,
            },
          },
        },
      ],
      input.seatId,
    );

    return booking;
  }

  async releaseSeat(input: ReleaseSeatInput): Promise<void> {
    const condition = heldByHoldCondition(input.holdId);

    await runTransaction(
      this.doc,
      [
        {
          Update: {
            TableName: this.tableName,
            Key: seatKey(input.eventId, input.seatId),
            UpdateExpression:
              'SET #status = :available, version = version + :one REMOVE holdId, heldBy, holdExpiresAt',
            ConditionExpression: condition.expression,
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: { ...condition.values, ':available': 'AVAILABLE', ':one': 1 },
          },
        },
        {
          Update: {
            TableName: this.tableName,
            Key: holdKey(input.holdId),
            UpdateExpression: 'SET #status = :newStatus',
            ExpressionAttributeNames: { '#status': 'status' },
            ExpressionAttributeValues: { ':newStatus': input.newHoldStatus },
          },
        },
      ],
      input.seatId,
    );
  }
}
