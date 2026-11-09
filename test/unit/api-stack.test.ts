import { App, Duration, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import { ApiStack } from '../../lib/api-stack';

describe('ApiStack', () => {
  const app = new App();
  const supportStack = new Stack(app, 'SupportStack');
  const table = new dynamodb.Table(supportStack, 'Table', {
    partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
  });
  const idempotencyTable = new dynamodb.Table(supportStack, 'IdempotencyTable', {
    partitionKey: { name: 'id', type: dynamodb.AttributeType.STRING },
  });
  const stateMachine = new sfn.StateMachine(supportStack, 'StateMachine', {
    definitionBody: sfn.DefinitionBody.fromChainable(new sfn.Succeed(supportStack, 'Done')),
    timeout: Duration.minutes(5),
  });

  const template = Template.fromStack(
    new ApiStack(app, 'TestApiStack', { table, idempotencyTable, holdTtlSeconds: 300, stateMachine }),
  );

  it('creates a REST API', () => {
    template.hasResourceProperties('AWS::ApiGateway::RestApi', { Name: 'seat-booking-api' });
  });

  it('creates eight Lambda functions', () => {
    template.resourceCountIs('AWS::Lambda::Function', 8);
  });

  it('creates the expected API methods', () => {
    template.resourceCountIs('AWS::ApiGateway::Method', 8);
  });
});
