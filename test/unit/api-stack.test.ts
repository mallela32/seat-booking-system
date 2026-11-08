import { App, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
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

  const template = Template.fromStack(
    new ApiStack(app, 'TestApiStack', { table, idempotencyTable, holdTtlSeconds: 300 }),
  );

  it('creates a REST API', () => {
    template.hasResourceProperties('AWS::ApiGateway::RestApi', { Name: 'seat-booking-api' });
  });

  it('creates six Lambda functions', () => {
    template.resourceCountIs('AWS::Lambda::Function', 6);
  });

  it('creates the expected API methods', () => {
    template.resourceCountIs('AWS::ApiGateway::Method', 6);
  });
});
