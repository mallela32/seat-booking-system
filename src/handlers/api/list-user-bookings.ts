import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getUserId } from '../../shared/auth';
import { loadConfig } from '../../shared/config';
import { errorResponse, json } from '../../shared/http';
import { docClient } from '../../repositories/dynamo-client';
import { BookingsRepository } from '../../repositories/bookings-repository';

const config = loadConfig();
const bookingsRepository = new BookingsRepository(docClient, config.tableName);

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const userId = getUserId(event);
    const bookings = await bookingsRepository.listBookingsByUser(userId);
    return json(200, { bookings });
  } catch (err) {
    return errorResponse(err);
  }
};
