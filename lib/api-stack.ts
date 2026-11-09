import * as path from 'path';
import { Duration, Stack, StackProps } from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import { Construct } from 'constructs';

export interface ApiStackProps extends StackProps {
  table: dynamodb.Table;
  idempotencyTable: dynamodb.Table;
  holdTtlSeconds: number;
  stateMachine: sfn.IStateMachine;
}

export class ApiStack extends Stack {
  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const commonEnv = {
      TABLE_NAME: props.table.tableName,
      IDEMPOTENCY_TABLE_NAME: props.idempotencyTable.tableName,
      HOLD_TTL_SECONDS: String(props.holdTtlSeconds),
      WORKFLOW_STATE_MACHINE_ARN: props.stateMachine.stateMachineArn,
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
    const confirmHoldFn = makeHandler('ConfirmHoldFunction', 'confirm-hold.ts');
    const releaseHoldFn = makeHandler('ReleaseHoldFunction', 'release-hold.ts');

    props.stateMachine.grantStartExecution(holdSeatFn);
    props.stateMachine.grantTaskResponse(confirmHoldFn);
    props.stateMachine.grantTaskResponse(releaseHoldFn);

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
    const holdById = holds.addResource('{holdId}');
    holdById.addMethod('GET', new apigateway.LambdaIntegration(getHoldFn));
    holdById.addMethod('DELETE', new apigateway.LambdaIntegration(releaseHoldFn));
    holdById.addResource('confirm').addMethod('POST', new apigateway.LambdaIntegration(confirmHoldFn));

    const bookings = api.root.addResource('bookings');
    bookings.addResource('{bookingId}').addMethod('GET', new apigateway.LambdaIntegration(getBookingFn));

    const userBookings = api.root.addResource('users').addResource('me').addResource('bookings');
    userBookings.addMethod('GET', new apigateway.LambdaIntegration(listUserBookingsFn));
  }
}
