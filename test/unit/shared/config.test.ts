import { loadConfig } from '../../../src/shared/config';

describe('loadConfig', () => {
  it('applies defaults', () => {
    const c = loadConfig({ TABLE_NAME: 't' });
    expect(c).toEqual({
      holdTtlSeconds: 300,
      tableName: 't',
      idempotencyTableName: 'SeatBookingIdempotency',
      kafkaTopic: 'booking-events',
      kafkaBrokers: [],
      kafkaAuthMode: 'NONE',
      awsRegion: 'ap-south-1',
    });
  });
  it('enables IAM auth mode only when explicitly requested', () => {
    expect(loadConfig({ TABLE_NAME: 't' }).kafkaAuthMode).toBe('NONE');
    expect(loadConfig({ TABLE_NAME: 't', KAFKA_AUTH_MODE: 'IAM' }).kafkaAuthMode).toBe('IAM');
    expect(loadConfig({ TABLE_NAME: 't', KAFKA_AUTH_MODE: 'bogus' }).kafkaAuthMode).toBe('NONE');
  });
  it('reads the AWS region override', () => {
    expect(loadConfig({ TABLE_NAME: 't', AWS_REGION: 'us-east-1' }).awsRegion).toBe('us-east-1');
  });
  it('parses overrides', () => {
    const c = loadConfig({ TABLE_NAME: 't', HOLD_TTL_SECONDS: '60', KAFKA_BROKERS: 'a:1, b:2' });
    expect(c.holdTtlSeconds).toBe(60);
    expect(c.kafkaBrokers).toEqual(['a:1', 'b:2']);
  });
  it('reads the workflow state machine ARN when set', () => {
    const c = loadConfig({ TABLE_NAME: 't', WORKFLOW_STATE_MACHINE_ARN: 'arn:aws:states:::x' });
    expect(c.workflowStateMachineArn).toBe('arn:aws:states:::x');
  });
  it('leaves the workflow state machine ARN undefined when unset', () => {
    const c = loadConfig({ TABLE_NAME: 't' });
    expect(c.workflowStateMachineArn).toBeUndefined();
  });
  it('requires TABLE_NAME', () => {
    expect(() => loadConfig({})).toThrow('TABLE_NAME');
  });
  it.each(['0', '-1', 'abc', '1.5'])('rejects invalid TTL %s', (v) => {
    expect(() => loadConfig({ TABLE_NAME: 't', HOLD_TTL_SECONDS: v })).toThrow('HOLD_TTL_SECONDS');
  });
});
