import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { z } from 'zod';
import { getUserId } from '../../shared/auth';
import { loadConfig } from '../../shared/config';
import { NotFoundError } from '../../shared/errors';
import { errorResponse, json } from '../../shared/http';
import { docClient } from '../../repositories/dynamo-client';
import { HoldsRepository } from '../../repositories/holds-repository';

const pathParamsSchema = z.object({ holdId: z.string().min(1) });

const config = loadConfig();
const holdsRepository = new HoldsRepository(docClient, config.tableName);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    getUserId(event);
    const { holdId } = pathParamsSchema.parse(event.pathParameters ?? {});
    const hold = await holdsRepository.getHold(holdId);
    if (!hold) throw new NotFoundError(`Hold ${holdId} not found`);
    return json(200, hold);
  } catch (err) {
    return errorResponse(err);
  }
};
