import { randomUUID } from 'crypto';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { z } from 'zod';
import { IdempotencyConfig, makeIdempotent } from '@aws-lambda-powertools/idempotency';
import { DynamoDBPersistenceLayer } from '@aws-lambda-powertools/idempotency/dynamodb';
import { ExecutionAlreadyExists, StartExecutionCommand } from '@aws-sdk/client-sfn';
import { sfnClient } from '../../clients/sfn-client';
import { getUserId } from '../../shared/auth';
import { loadConfig } from '../../shared/config';
import { NotFoundError } from '../../shared/errors';
import { errorResponse, getHeader, json } from '../../shared/http';
import { docClient } from '../../repositories/dynamo-client';
import { SeatsRepository } from '../../repositories/seats-repository';
import { HoldEntity } from '../../domain/types';

const pathParamsSchema = z.object({ eventId: z.string().min(1), seatId: z.string().min(1) });

const config = loadConfig();
const seatsRepository = new SeatsRepository(docClient, config.tableName);

interface HoldRequest {
  idempotencyKey?: string;
  eventId: string;
  seatId: string;
  userId: string;
}

/**
 * Starts the hold lifecycle workflow for a hold. A failure here is logged, not thrown: the
 * seat is already held in DynamoDB, and lazy expiry (ADR 0005) still protects it even if the
 * workflow never starts, so the API stays available rather than failing the whole request.
 */
async function startHoldWorkflow(hold: HoldEntity): Promise<void> {
  if (!config.workflowStateMachineArn) return;
  try {
    await sfnClient.send(
      new StartExecutionCommand({
        stateMachineArn: config.workflowStateMachineArn,
        name: hold.holdId,
        input: JSON.stringify({
          holdId: hold.holdId,
          eventId: hold.eventId,
          seatId: hold.seatId,
          userId: hold.userId,
        }),
      }),
    );
  } catch (err) {
    if (err instanceof ExecutionAlreadyExists) return;
    console.error('Failed to start hold lifecycle workflow', err);
  }
}

export async function doHold(input: HoldRequest): Promise<HoldEntity> {
  const seat = await seatsRepository.getSeat(input.eventId, input.seatId);
  if (!seat) throw new NotFoundError(`Seat ${input.seatId} not found`);
  const hold = await seatsRepository.holdSeat({
    eventId: input.eventId,
    seatId: input.seatId,
    userId: input.userId,
    holdId: randomUUID(),
    holdTtlSeconds: config.holdTtlSeconds,
  });
  await startHoldWorkflow(hold);
  return hold;
}

const holdIdempotently = makeIdempotent(doHold, {
  persistenceStore: new DynamoDBPersistenceLayer({ tableName: config.idempotencyTableName }),
  config: new IdempotencyConfig({ eventKeyJmesPath: 'idempotencyKey', throwOnNoIdempotencyKey: false }),
});

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const userId = getUserId(event);
    const { eventId, seatId } = pathParamsSchema.parse(event.pathParameters ?? {});
    const idempotencyKey = getHeader(event.headers, 'Idempotency-Key');
    const hold = await holdIdempotently({ idempotencyKey, eventId, seatId, userId });
    return json(201, hold);
  } catch (err) {
    return errorResponse(err);
  }
};
