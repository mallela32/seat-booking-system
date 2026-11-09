import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { z } from 'zod';
import { IdempotencyConfig, makeIdempotent } from '@aws-lambda-powertools/idempotency';
import { DynamoDBPersistenceLayer } from '@aws-lambda-powertools/idempotency/dynamodb';
import { SendTaskFailureCommand, SendTaskSuccessCommand } from '@aws-sdk/client-sfn';
import { sfnClient } from '../../clients/sfn-client';
import { getUserId } from '../../shared/auth';
import { loadConfig } from '../../shared/config';
import {
  ForbiddenError,
  HoldExpiredError,
  HoldNotActiveError,
  HoldNotReadyError,
  NotFoundError,
} from '../../shared/errors';
import { errorResponse, getHeader, json, parseJsonBody } from '../../shared/http';
import { docClient } from '../../repositories/dynamo-client';
import { HoldsRepository } from '../../repositories/holds-repository';
import { charge, refund, PaymentDeclinedError } from '../../payment/payment-service';

const pathParamsSchema = z.object({ holdId: z.string().min(1) });
const bodySchema = z.object({ paymentToken: z.string().min(1) });

const config = loadConfig();
const holdsRepository = new HoldsRepository(docClient, config.tableName);

interface ConfirmRequest {
  idempotencyKey?: string;
  holdId: string;
  userId: string;
  paymentToken: string;
}

interface ConfirmResult {
  holdId: string;
  status: 'CONFIRMING';
  statusUrl: string;
}

/**
 * The payment-succeeded-but-timed-out race (ADR 0006): SendTaskSuccess can fail with
 * TaskTimedOut if the hold's workflow wait already timed out. When that happens the payment
 * must be refunded and the caller told the hold expired, even though payment succeeded.
 */
function isTaskTimedOut(err: unknown): boolean {
  return err instanceof Error && err.name === 'TaskTimedOut';
}

export async function doConfirm(input: ConfirmRequest): Promise<ConfirmResult> {
  const hold = await holdsRepository.getHold(input.holdId);
  if (!hold) throw new NotFoundError(`Hold ${input.holdId} not found`);
  if (hold.userId !== input.userId) throw new ForbiddenError();
  if (hold.status === 'EXPIRED') throw new HoldExpiredError();
  if (hold.status !== 'ACTIVE') throw new HoldNotActiveError(input.holdId);
  if (!hold.taskToken) throw new HoldNotReadyError(input.holdId);

  await holdsRepository.setConfirming(input.holdId);

  const statusUrl = `/holds/${input.holdId}`;

  let paymentId: string;
  try {
    paymentId = (await charge(input.paymentToken)).paymentId;
  } catch (err) {
    if (!(err instanceof PaymentDeclinedError)) throw err;
    await sfnClient.send(
      new SendTaskFailureCommand({ taskToken: hold.taskToken, error: 'PaymentFailed', cause: 'Payment declined' }),
    );
    return { holdId: input.holdId, status: 'CONFIRMING', statusUrl };
  }

  try {
    await sfnClient.send(
      new SendTaskSuccessCommand({
        taskToken: hold.taskToken,
        output: JSON.stringify({
          eventId: hold.eventId,
          seatId: hold.seatId,
          holdId: hold.holdId,
          userId: hold.userId,
          paymentId,
        }),
      }),
    );
  } catch (err) {
    if (!isTaskTimedOut(err)) throw err;
    await refund(paymentId);
    throw new HoldExpiredError();
  }

  return { holdId: input.holdId, status: 'CONFIRMING', statusUrl };
}

const confirmIdempotently = makeIdempotent(doConfirm, {
  persistenceStore: new DynamoDBPersistenceLayer({ tableName: config.idempotencyTableName }),
  config: new IdempotencyConfig({ eventKeyJmesPath: 'idempotencyKey', throwOnNoIdempotencyKey: false }),
});

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const userId = getUserId(event);
    const { holdId } = pathParamsSchema.parse(event.pathParameters ?? {});
    const { paymentToken } = bodySchema.parse(parseJsonBody(event.body));
    const idempotencyKey = getHeader(event.headers, 'Idempotency-Key');
    const result = await confirmIdempotently({ idempotencyKey, holdId, userId, paymentToken });
    return json(202, result);
  } catch (err) {
    return errorResponse(err);
  }
};
