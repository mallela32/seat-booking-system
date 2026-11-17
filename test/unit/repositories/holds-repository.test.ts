import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { HoldsRepository } from '../../../src/repositories/holds-repository';
import { HoldNotActiveError } from '../../../src/shared/errors';

const ddbMock = mockClient(DynamoDBDocumentClient);
const repo = new HoldsRepository(ddbMock as unknown as DynamoDBDocumentClient, 'SeatBooking');

beforeEach(() => ddbMock.reset());

describe('HoldsRepository', () => {
  it('gets a hold', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { holdId: 'h1', status: 'ACTIVE' } });
    expect((await repo.getHold('h1'))?.status).toBe('ACTIVE');
  });

  it('returns undefined for a missing hold', async () => {
    ddbMock.on(GetCommand).resolves({});
    expect(await repo.getHold('missing')).toBeUndefined();
  });

  it('stores the workflow task token on an active hold', async () => {
    ddbMock.on(UpdateCommand).resolves({});
    await expect(repo.storeTaskToken('h1', 'arn:execution', 'token')).resolves.toBeUndefined();
    expect(ddbMock).toHaveReceivedCommandWith(UpdateCommand, {
      ExpressionAttributeValues: expect.objectContaining({
        ':executionArn': 'arn:execution',
        ':taskToken': 'token',
        ':active': 'ACTIVE',
      }),
    });
  });

  it('throws HoldNotActiveError storing a task token on a non-active hold', async () => {
    ddbMock.on(UpdateCommand).rejects(
      new ConditionalCheckFailedException({ message: 'failed', $metadata: {} }),
    );
    await expect(repo.storeTaskToken('h1', 'arn:execution', 'token')).rejects.toThrow(HoldNotActiveError);
  });

  it('transitions an active hold to CONFIRMING', async () => {
    ddbMock.on(UpdateCommand).resolves({});
    await expect(repo.setConfirming('h1')).resolves.toBeUndefined();
    expect(ddbMock).toHaveReceivedCommandWith(UpdateCommand, {
      ExpressionAttributeValues: expect.objectContaining({ ':confirming': 'CONFIRMING' }),
    });
  });

  it('throws HoldNotActiveError confirming a non-active hold', async () => {
    ddbMock.on(UpdateCommand).rejects(
      new ConditionalCheckFailedException({ message: 'failed', $metadata: {} }),
    );
    await expect(repo.setConfirming('h1')).rejects.toThrow(HoldNotActiveError);
  });

  it('propagates non-condition errors unchanged', async () => {
    ddbMock.on(UpdateCommand).rejects(new Error('boom'));
    await expect(repo.setConfirming('h1')).rejects.toThrow('boom');
  });
});
