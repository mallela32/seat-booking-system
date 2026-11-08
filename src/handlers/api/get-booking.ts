import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { z } from 'zod';
import { getUserId } from '../../shared/auth';
import { loadConfig } from '../../shared/config';
import { NotFoundError } from '../../shared/errors';
import { errorResponse, json } from '../../shared/http';
import { docClient } from '../../repositories/dynamo-client';
import { BookingsRepository } from '../../repositories/bookings-repository';

const pathParamsSchema = z.object({ bookingId: z.string().min(1) });

const config = loadConfig();
const bookingsRepository = new BookingsRepository(docClient, config.tableName);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    getUserId(event);
    const { bookingId } = pathParamsSchema.parse(event.pathParameters ?? {});
    const booking = await bookingsRepository.getBooking(bookingId);
    if (!booking) throw new NotFoundError(`Booking ${bookingId} not found`);
    return json(200, booking);
  } catch (err) {
    return errorResponse(err);
  }
};
