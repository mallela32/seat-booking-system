import { createKafka } from '../../../src/clients/kafka-client';
import { Config } from '../../../src/shared/config';

const baseConfig: Config = {
  holdTtlSeconds: 60,
  tableName: 't',
  idempotencyTableName: 'i',
  kafkaTopic: 'booking-events',
  kafkaBrokers: ['localhost:19092'],
  kafkaAuthMode: 'NONE',
  awsRegion: 'ap-south-1',
};

describe('createKafka', () => {
  it('builds a plaintext client in NONE auth mode', () => {
    expect(() => createKafka(baseConfig)).not.toThrow();
  });

  it('builds an IAM/OAUTHBEARER client in IAM auth mode', () => {
    expect(() => createKafka({ ...baseConfig, kafkaAuthMode: 'IAM' })).not.toThrow();
  });
});
