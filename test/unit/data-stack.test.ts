import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { DataStack } from '../../lib/data-stack';

describe('DataStack', () => {
  const template = Template.fromStack(new DataStack(new App(), 'TestDataStack'));

  it('creates the SeatBooking table with a GSI and streams enabled', () => {
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'SeatBooking',
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      StreamSpecification: { StreamViewType: 'NEW_AND_OLD_IMAGES' },
      TimeToLiveSpecification: { AttributeName: 'ttl', Enabled: true },
      BillingMode: 'PAY_PER_REQUEST',
      GlobalSecondaryIndexes: [
        {
          IndexName: 'GSI1',
          KeySchema: [
            { AttributeName: 'GSI1PK', KeyType: 'HASH' },
            { AttributeName: 'GSI1SK', KeyType: 'RANGE' },
          ],
        },
      ],
    });
  });

  it('creates the idempotency table with TTL', () => {
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      TableName: 'SeatBookingIdempotency',
      TimeToLiveSpecification: { AttributeName: 'expiration', Enabled: true },
    });
  });
});
