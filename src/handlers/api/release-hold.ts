import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { z } from 'zod';
import { SendTaskFailureCommand } from '@aws-sdk/client-sfn';
import { sfnClient } from '../../clients/sfn-client';
import { getUserId } from '../../shared/auth';
import { loadConfig } from '../../shared/config';
import { ForbiddenError, HoldNotActiveError, HoldNotReadyError, NotFoundError } from '../../shared/errors';
import { errorResponse, json } from '../../shared/http';
import { docClient } from '../../repositories/dynamo-client';
import { HoldsRepository } from '../../repositories/holds-repository';

const pathParamsSchema = z.object({ holdId: z.string().min(1) });

const config = loadConfig();
const holdsRepository = new HoldsRepository(docClient, config.tableName);

interface ReleaseResult {
  holdId: string;
  status: string;
}

/** The task's already resolved (completed, failed or timed out) — treat a retry as a no-op. */
function isAlreadyResolved(err: unknown): boolean {
  return err instanceof Error && err.name === 'TaskDoesNotExist';
}

export async function doRelease(input: { holdId: string; userId: string }): Promise<ReleaseResult> {
  const hold = await holdsRepository.getHold(input.holdId);
  if (!hold) throw new NotFoundError(`Hold ${input.holdId} not found`);
  if (hold.userId !== input.userId) throw new ForbiddenError();
  if (hold.status === 'RELEASED') return { holdId: input.holdId, status: hold.status };
  if (hold.status !== 'ACTIVE') throw new HoldNotActiveError(input.holdId);
  if (!hold.taskToken) throw new HoldNotReadyError(input.holdId);

  try {
    await sfnClient.send(
      new SendTaskFailureCommand({ taskToken: hold.taskToken, error: 'UserReleased', cause: 'Released by user' }),
    );
  } catch (err) {
    if (!isAlreadyResolved(err)) throw err;
  }

  // The seat/hold transition itself happens asynchronously in the ReleaseHold workflow Lambda.
  return { holdId: input.holdId, status: hold.status };
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const userId = getUserId(event);
    const { holdId } = pathParamsSchema.parse(event.pathParameters ?? {});
    const result = await doRelease({ holdId, userId });
    return json(200, result);
  } catch (err) {
    return errorResponse(err);
  }
};
