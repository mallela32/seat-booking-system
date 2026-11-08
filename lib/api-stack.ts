import * as path from 'path';
import { Duration, Stack, StackProps } from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Construct } from 'constructs';

export interface ApiStackProps extends StackProps {
  table: dynamodb.Table;
  idempotencyTable: dynamodb.Table;
  holdTtlSeconds: number;
}

export class ApiStack extends Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const commonEnv = {
      TABLE_NAME: props.table.tableName,
      IDEMPOTENCY_TABLE_NAME: props.idempotencyTable.tableName,
      HOLD_TTL_SECONDS: String(props.holdTtlSeconds),
    };

    const makeHandler = (id: string, entryFile: string): NodejsFunction => {
      const fn = new NodejsFunction(this, id, {
        entry: path.join(__dirname, '..', 'src', 'handlers', 'api', entryFile),
        handler: 'handler',
        runtime: Runtime.NODEJS_22_X,
        timeout: Duration.seconds(10),
        environment: commonEnv,
      });
      props.table.grantReadWriteData(fn);
      props.idempotencyTable.grantReadWriteData(fn);
      return fn;
    };

    const createEventFn = makeHandler('CreateEventFunction', 'create-event.ts');
    const listSeatsFn = makeHandler('ListSeatsFunction', 'list-seats.ts');
    const holdSeatFn = makeHandler('HoldSeatFunction', 'hold-seat.ts');
    const getHoldFn = makeHandler('GetHoldFunction', 'get-hold.ts');
    const getBookingFn = makeHandler('GetBookingFunction', 'get-booking.ts');
    const listUserBookingsFn = makeHandler('ListUserBookingsFunction', 'list-user-bookings.ts');

    const api = new apigateway.RestApi(this, 'SeatBookingApi', {
      restApiName: 'seat-booking-api',
      deployOptions: { throttlingRateLimit: 50, throttlingBurstLimit: 20 },
    });

    const events = api.root.addResource('events');
    events.addMethod('POST', new apigateway.LambdaIntegration(createEventFn));

    const eventById = events.addResource('{eventId}');
    const seats = eventById.addResource('seats');
    seats.addMethod('GET', new apigateway.LambdaIntegration(listSeatsFn));

    const seatById = seats.addResource('{seatId}');
    seatById.addResource('hold').addMethod('POST', new apigateway.LambdaIntegration(holdSeatFn));

    const holds = api.root.addResource('holds');
    holds.addResource('{holdId}').addMethod('GET', new apigateway.LambdaIntegration(getHoldFn));

    const bookings = api.root.addResource('bookings');
    bookings.addResource('{bookingId}').addMethod('GET', new apigateway.LambdaIntegration(getBookingFn));

    const userBookings = api.root.addResource('users').addResource('me').addResource('bookings');
    userBookings.addMethod('GET', new apigateway.LambdaIntegration(listUserBookingsFn));
  }
}
