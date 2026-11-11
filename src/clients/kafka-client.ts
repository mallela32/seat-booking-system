import { Kafka, KafkaConfig, Producer, Consumer } from 'kafkajs';
import { generateAuthToken } from 'aws-msk-iam-sasl-signer-js';
import { Config } from '../shared/config';

/**
 * Same client code for local Redpanda and MSK: locally `kafkaAuthMode` is `NONE` (plaintext,
 * no SASL); on MSK it's `IAM`, using SASL/OAUTHBEARER with a token signed by the function's own
 * IAM role (no long-lived Kafka credentials anywhere).
 */
export function createKafka(config: Config): Kafka {
  const kafkaConfig: KafkaConfig = { brokers: config.kafkaBrokers, clientId: 'seat-booking-system' };

  if (config.kafkaAuthMode === 'IAM') {
    kafkaConfig.ssl = true;
    kafkaConfig.sasl = {
      mechanism: 'oauthbearer',
      oauthBearerProvider: async () => {
        const { token } = await generateAuthToken({ region: config.awsRegion });
        return { value: token };
      },
    };
  }

  return new Kafka(kafkaConfig);
}

export function createProducer(config: Config): Producer {
  return createKafka(config).producer();
}

export function createConsumer(config: Config, groupId: string): Consumer {
  return createKafka(config).consumer({ groupId });
}
