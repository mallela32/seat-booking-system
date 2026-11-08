import { randomUUID } from 'crypto';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { z } from 'zod';
import { loadConfig } from '../../shared/config';
import { errorResponse, json, parseJsonBody } from '../../shared/http';
import { docClient } from '../../repositories/dynamo-client';
import { EventsRepository } from '../../repositories/events-repository';

const bodySchema = z.object({
  eventId: z.string().min(1).optional(),
  name: z.string().min(1),
  venue: z.string().min(1),
  startsAt: z.string().datetime(),
  seatIds: z.array(z.string().min(1)).min(1),
});

const config = loadConfig();
const eventsRepository = new EventsRepository(docClient, config.tableName);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const body = bodySchema.parse(parseJsonBody(event.body));
    const eventId = body.eventId ?? randomUUID();
    const eventEntity = {
      eventId,
      name: body.name,
      venue: body.venue,
      startsAt: body.startsAt,
      totalSeats: body.seatIds.length,
    };
    await eventsRepository.createEvent(eventEntity, body.seatIds);
    return json(201, eventEntity);
  } catch (err) {
    return errorResponse(err);
  }
};
