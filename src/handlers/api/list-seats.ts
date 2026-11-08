import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { z } from 'zod';
import { loadConfig } from '../../shared/config';
import { NotFoundError } from '../../shared/errors';
import { errorResponse, json } from '../../shared/http';
import { docClient } from '../../repositories/dynamo-client';
import { EventsRepository } from '../../repositories/events-repository';

const pathParamsSchema = z.object({ eventId: z.string().min(1) });

const config = loadConfig();
const eventsRepository = new EventsRepository(docClient, config.tableName);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const { eventId } = pathParamsSchema.parse(event.pathParameters ?? {});
    const eventEntity = await eventsRepository.getEvent(eventId);
    if (!eventEntity) throw new NotFoundError(`Event ${eventId} not found`);
    const seats = await eventsRepository.listSeats(eventId);
    return json(200, { seats });
  } catch (err) {
    return errorResponse(err);
  }
};
