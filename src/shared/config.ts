export interface Config {
  holdTtlSeconds: number;
  tableName: string;
  idempotencyTableName: string;
  kafkaTopic: string;
  kafkaBrokers: string[];
  kafkaAuthMode: 'IAM' | 'NONE';
  awsRegion: string;
  workflowStateMachineArn?: string;
}

type Env = Record<string, string | undefined>;

function required(env: Env, name: string): string {
  const value = env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

export function loadConfig(env: Env = process.env): Config {
  const ttlRaw = env.HOLD_TTL_SECONDS ?? '300';
  const holdTtlSeconds = Number(ttlRaw);
  if (!Number.isInteger(holdTtlSeconds) || holdTtlSeconds <= 0) {
    throw new Error(`HOLD_TTL_SECONDS must be a positive integer, got "${ttlRaw}"`);
  }
  return {
    holdTtlSeconds,
    tableName: required(env, 'TABLE_NAME'),
    idempotencyTableName: env.IDEMPOTENCY_TABLE_NAME ?? 'SeatBookingIdempotency',
    kafkaTopic: env.KAFKA_TOPIC ?? 'booking-events',
    kafkaBrokers: (env.KAFKA_BROKERS ?? '')
      .split(',')
      .map((b) => b.trim())
      .filter(Boolean),
    kafkaAuthMode: env.KAFKA_AUTH_MODE === 'IAM' ? 'IAM' : 'NONE',
    awsRegion: env.AWS_REGION ?? 'ap-south-1',
    workflowStateMachineArn: env.WORKFLOW_STATE_MACHINE_ARN,
  };
}
