import { App, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { StreamingStack } from '../../lib/streaming-stack';

describe('StreamingStack', () => {
  const app = new App();
  const supportStack = new Stack(app, 'SupportStack', { env: { region: 'ap-south-1' } });
  const table = new dynamodb.Table(supportStack, 'Table', {
    partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
    stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
  });

  const template = Template.fromStack(
    new StreamingStack(app, 'TestStreamingStack', {
      env: { region: 'ap-south-1' },
      table,
      kafkaTopic: 'booking-events',
    }),
  );

  it('creates an MSK cluster with IAM-only client authentication', () => {
    template.hasResourceProperties('AWS::MSK::Cluster', {
      ClusterName: 'seat-booking-kafka',
      ClientAuthentication: { Sasl: { Iam: { Enabled: true } } },
    });
  });

  it('creates a VPC with no NAT gateways', () => {
    template.resourceCountIs('AWS::EC2::NatGateway', 0);
  });

  it('creates the publisher and consumer Lambda functions', () => {
    // Plus one CDK-provided custom resource Lambda that calls kafka:GetBootstrapBrokers.
    template.resourceCountIs('AWS::Lambda::Function', 3);
  });

  it('creates a DynamoDB gateway VPC endpoint', () => {
    template.hasResourceProperties('AWS::EC2::VPCEndpoint', { VpcEndpointType: 'Gateway' });
  });

  it('creates DLQ queues for the publisher and consumer event sources', () => {
    template.resourceCountIs('AWS::SQS::Queue', 2);
  });
});
