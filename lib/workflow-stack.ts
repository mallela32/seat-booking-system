import * as path from 'path';
import { Duration, Stack, StackProps } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as tasks from 'aws-cdk-lib/aws-stepfunctions-tasks';
import { Construct } from 'constructs';

export interface WorkflowStackProps extends StackProps {
  table: dynamodb.Table;
  holdTtlSeconds: number;
}

const retryProps: sfn.RetryProps = {
  errors: ['Lambda.ServiceException', 'Lambda.AWSLambdaException', 'Lambda.SdkClientException'],
  interval: Duration.seconds(1),
  maxAttempts: 3,
  backoffRate: 2,
};

export class WorkflowStack extends Stack {
  readonly stateMachine: sfn.StateMachine;

  constructor(scope: Construct, id: string, props: WorkflowStackProps) {
    super(scope, id, props);

    const makeHandler = (handlerId: string, entryFile: string): NodejsFunction => {
      const fn = new NodejsFunction(this, handlerId, {
        entry: path.join(__dirname, '..', 'src', 'handlers', 'workflow', entryFile),
        handler: 'handler',
        runtime: Runtime.NODEJS_22_X,
        timeout: Duration.seconds(10),
        environment: { TABLE_NAME: props.table.tableName },
      });
      props.table.grantReadWriteData(fn);
      return fn;
    };

    const storeTaskTokenFn = makeHandler('StoreTaskTokenFunction', 'store-task-token.ts');
    const confirmBookingFn = makeHandler('ConfirmBookingFunction', 'confirm-booking.ts');
    const expireHoldFn = makeHandler('ExpireHoldFunction', 'expire-hold.ts');
    const releaseHoldFn = makeHandler('ReleaseHoldFunction', 'release-hold.ts');

    const succeed = new sfn.Succeed(this, 'HoldLifecycleComplete');

    const confirmBooking = new tasks.LambdaInvoke(this, 'ConfirmBooking', {
      lambdaFunction: confirmBookingFn,
      payloadResponseOnly: true,
    })
      .addRetry(retryProps)
      .next(succeed);

    const expireHold = new tasks.LambdaInvoke(this, 'ExpireHold', {
      lambdaFunction: expireHoldFn,
      payload: sfn.TaskInput.fromObject({
        holdId: sfn.JsonPath.stringAt('$.holdId'),
        eventId: sfn.JsonPath.stringAt('$.eventId'),
        seatId: sfn.JsonPath.stringAt('$.seatId'),
      }),
      payloadResponseOnly: true,
    })
      .addRetry(retryProps)
      .next(succeed);

    const releaseHoldUserReleased = new tasks.LambdaInvoke(this, 'ReleaseHoldUserReleased', {
      lambdaFunction: releaseHoldFn,
      payload: sfn.TaskInput.fromObject({
        holdId: sfn.JsonPath.stringAt('$.holdId'),
        eventId: sfn.JsonPath.stringAt('$.eventId'),
        seatId: sfn.JsonPath.stringAt('$.seatId'),
        newStatus: 'RELEASED',
      }),
      payloadResponseOnly: true,
    })
      .addRetry(retryProps)
      .next(succeed);

    const releaseHoldPaymentFailed = new tasks.LambdaInvoke(this, 'ReleaseHoldPaymentFailed', {
      lambdaFunction: releaseHoldFn,
      payload: sfn.TaskInput.fromObject({
        holdId: sfn.JsonPath.stringAt('$.holdId'),
        eventId: sfn.JsonPath.stringAt('$.eventId'),
        seatId: sfn.JsonPath.stringAt('$.seatId'),
        newStatus: 'PAYMENT_FAILED',
      }),
      payloadResponseOnly: true,
    })
      .addRetry(retryProps)
      .next(succeed);

    const storeTaskTokenAndWait = new tasks.LambdaInvoke(this, 'StoreTaskTokenAndWait', {
      lambdaFunction: storeTaskTokenFn,
      integrationPattern: sfn.IntegrationPattern.WAIT_FOR_TASK_TOKEN,
      payload: sfn.TaskInput.fromObject({
        holdId: sfn.JsonPath.stringAt('$.holdId'),
        executionArn: sfn.JsonPath.stringAt('$$.Execution.Id'),
        taskToken: sfn.JsonPath.taskToken,
      }),
      taskTimeout: sfn.Timeout.duration(Duration.seconds(props.holdTtlSeconds)),
    })
      .addRetry(retryProps)
      .addCatch(releaseHoldUserReleased, { errors: ['UserReleased'], resultPath: '$.error' })
      .addCatch(releaseHoldPaymentFailed, { errors: ['PaymentFailed'], resultPath: '$.error' })
      .addCatch(expireHold, { errors: ['States.Timeout'], resultPath: '$.error' })
      .next(confirmBooking);

    this.stateMachine = new sfn.StateMachine(this, 'HoldLifecycleStateMachine', {
      stateMachineName: 'HoldLifecycle',
      definitionBody: sfn.DefinitionBody.fromChainable(storeTaskTokenAndWait),
      stateMachineType: sfn.StateMachineType.STANDARD,
      timeout: Duration.seconds(props.holdTtlSeconds + 60),
    });
  }
}
