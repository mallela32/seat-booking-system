import * as path from 'path';
import { Duration, Stack, StackProps } from 'aws-cdk-lib';
import { AwsCustomResource, AwsCustomResourcePolicy, PhysicalResourceId } from 'aws-cdk-lib/custom-resources';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Runtime, StartingPosition } from 'aws-cdk-lib/aws-lambda';
import { DynamoEventSource, ManagedKafkaEventSource, SqsDlq } from 'aws-cdk-lib/aws-lambda-event-sources';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as msk from 'aws-cdk-lib/aws-msk';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import { Construct } from 'constructs';

export interface StreamingStackProps extends StackProps {
  table: dynamodb.Table;
  kafkaTopic: string;
}

/**
 * MSK, its VPC, and the publisher/consumer Lambdas. Deployable and destroyable independently
 * of the rest of the app (`cdk deploy StreamingStack` / `cdk destroy StreamingStack`) because
 * MSK is billed hourly, unlike the on-demand resources in the other stacks (ADR 0007).
 *
 * TODO(owner): this stack synthesizes but has never been deployed. Before running
 * `cdk deploy StreamingStack`, get a cost estimate for both MSK Serverless and the smallest
 * provisioned option (section 8 of the plan) and choose one explicitly.
 */
export class StreamingStack extends Stack {
  constructor(scope: Construct, id: string, props: StreamingStackProps) {
    super(scope, id, props);

    // No NAT gateway: the publisher/consumer Lambdas only need to reach the MSK brokers (same
    // VPC) and DynamoDB (via the gateway endpoint below) — never the public internet.
    const vpc = new ec2.Vpc(this, 'Vpc', {
      ipAddresses: ec2.IpAddresses.cidr('10.42.0.0/16'),
      availabilityZones: [`${this.region}a`, `${this.region}b`],
      natGateways: 0,
      subnetConfiguration: [{ name: 'isolated', subnetType: ec2.SubnetType.PRIVATE_ISOLATED, cidrMask: 24 }],
    });
    vpc.addGatewayEndpoint('DynamoDbEndpoint', { service: ec2.GatewayVpcEndpointAwsService.DYNAMODB });

    const lambdaSg = new ec2.SecurityGroup(this, 'LambdaSecurityGroup', { vpc, allowAllOutbound: true });
    const mskSg = new ec2.SecurityGroup(this, 'MskSecurityGroup', { vpc, allowAllOutbound: true });
    mskSg.addIngressRule(lambdaSg, ec2.Port.tcp(9098), 'Kafka IAM auth from the publisher/consumer Lambdas');

    // kafka.t3.small / 2 brokers is the smallest provisioned MSK footprint; see the TODO above
    // before deploying — MSK Serverless is a real alternative not yet priced out here.
    const cluster = new msk.CfnCluster(this, 'Cluster', {
      clusterName: 'seat-booking-kafka',
      kafkaVersion: '3.6.0',
      numberOfBrokerNodes: 2,
      brokerNodeGroupInfo: {
        instanceType: 'kafka.t3.small',
        clientSubnets: vpc.isolatedSubnets.map((subnet) => subnet.subnetId),
        securityGroups: [mskSg.securityGroupId],
        storageInfo: { ebsStorageInfo: { volumeSize: 100 } },
      },
      encryptionInfo: { encryptionInTransit: { clientBroker: 'TLS', inCluster: true } },
      clientAuthentication: { sasl: { iam: { enabled: true } } },
    });

    const topicArn = `arn:${this.partition}:kafka:${this.region}:${this.account}:topic/seat-booking-kafka/*/${props.kafkaTopic}`;
    const groupArn = `arn:${this.partition}:kafka:${this.region}:${this.account}:group/seat-booking-kafka/*/*`;
    const connectPolicy = new iam.PolicyStatement({
      actions: ['kafka-cluster:Connect', 'kafka-cluster:DescribeTopic', 'kafka-cluster:DescribeCluster'],
      resources: [cluster.attrArn, topicArn],
    });

    const publisherDlq = new sqs.Queue(this, 'PublisherDlq', { retentionPeriod: Duration.days(14) });
    const consumerDlq = new sqs.Queue(this, 'ConsumerDlq', { retentionPeriod: Duration.days(14) });

    // AWS::MSK::Cluster has no Fn::GetAtt for its broker strings (only Arn/CurrentVersion), so
    // the only way to get them at deploy time is a custom resource calling kafka:GetBootstrapBrokers.
    const bootstrapBrokers = new AwsCustomResource(this, 'BootstrapBrokers', {
      onCreate: {
        service: 'Kafka',
        action: 'getBootstrapBrokers',
        parameters: { ClusterArn: cluster.attrArn },
        physicalResourceId: PhysicalResourceId.of(cluster.attrArn),
      },
      onUpdate: {
        service: 'Kafka',
        action: 'getBootstrapBrokers',
        parameters: { ClusterArn: cluster.attrArn },
        physicalResourceId: PhysicalResourceId.of(cluster.attrArn),
      },
      policy: AwsCustomResourcePolicy.fromSdkCalls({ resources: [cluster.attrArn] }),
      installLatestAwsSdk: false,
    });
    bootstrapBrokers.node.addDependency(cluster);
    const kafkaBrokers = bootstrapBrokers.getResponseField('BootstrapBrokerStringSaslIam');

    const publisherFn = new NodejsFunction(this, 'EventPublisherFunction', {
      entry: path.join(__dirname, '..', 'src', 'handlers', 'streaming', 'event-publisher.ts'),
      handler: 'handler',
      runtime: Runtime.NODEJS_22_X,
      timeout: Duration.seconds(30),
      vpc,
      vpcSubnets: { subnets: vpc.isolatedSubnets },
      securityGroups: [lambdaSg],
      environment: {
        TABLE_NAME: props.table.tableName,
        KAFKA_TOPIC: props.kafkaTopic,
        KAFKA_BROKERS: kafkaBrokers,
        KAFKA_AUTH_MODE: 'IAM',
      },
    });
    publisherFn.addToRolePolicy(connectPolicy);
    publisherFn.addToRolePolicy(
      new iam.PolicyStatement({ actions: ['kafka-cluster:WriteData'], resources: [topicArn] }),
    );
    publisherFn.addEventSource(
      new DynamoEventSource(props.table, {
        startingPosition: StartingPosition.LATEST,
        retryAttempts: 3,
        bisectBatchOnError: true,
        onFailure: new SqsDlq(publisherDlq),
      }),
    );

    const consumerFn = new NodejsFunction(this, 'NotificationConsumerFunction', {
      entry: path.join(__dirname, '..', 'src', 'handlers', 'streaming', 'notification-consumer.ts'),
      handler: 'handler',
      runtime: Runtime.NODEJS_22_X,
      timeout: Duration.seconds(30),
      vpc,
      vpcSubnets: { subnets: vpc.isolatedSubnets },
      securityGroups: [lambdaSg],
      environment: { TABLE_NAME: props.table.tableName },
    });
    props.table.grantReadWriteData(consumerFn);
    consumerFn.addToRolePolicy(connectPolicy);
    consumerFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['kafka-cluster:ReadData', 'kafka-cluster:AlterGroup', 'kafka-cluster:DescribeGroup'],
        resources: [topicArn, groupArn],
      }),
    );
    consumerFn.addEventSource(
      new ManagedKafkaEventSource({
        clusterArn: cluster.attrArn,
        topic: props.kafkaTopic,
        startingPosition: StartingPosition.TRIM_HORIZON,
        onFailure: new SqsDlq(consumerDlq),
      }),
    );
  }
}
