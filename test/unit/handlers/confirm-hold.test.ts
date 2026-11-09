import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { SendTaskFailureCommand, SendTaskSuccessCommand, SFNClient } from '@aws-sdk/client-sfn';
import { doConfirm } from '../../../src/handlers/api/confirm-hold';
import { ForbiddenError, HoldExpiredError, HoldNotActiveError, HoldNotReadyError, NotFoundError } from '../../../src/shared/errors';

const ddbMock = mockClient(DynamoDBDocumentClient);
const sfnMock = mockClient(SFNClient);

beforeEach(() => {
  ddbMock.reset();
  sfnMock.reset();
});

const activeHold = {
  holdId: 'h1',
  eventId: 'e1',
  seatId: 'A1',
  userId: 'u1',
  status: 'ACTIVE',
  expiresAt: new Date().toISOString(),
  createdAt: new Date().toISOString(),
  taskToken: 'token',
};

describe('doConfirm', () => {
  it('throws NotFoundError for a missing hold', async () => {
    ddbMock.on(GetCommand).resolves({});
    await expect(doConfirm({ holdId: 'h1', userId: 'u1', paymentToken: 'tok_ok' })).rejects.toThrow(
      NotFoundError,
    );
  });

  it('throws ForbiddenError when the caller is not the hold owner', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { ...activeHold, userId: 'other' } });
    await expect(doConfirm({ holdId: 'h1', userId: 'u1', paymentToken: 'tok_ok' })).rejects.toThrow(
      ForbiddenError,
    );
  });

  it('throws HoldExpiredError for an expired hold', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { ...activeHold, status: 'EXPIRED' } });
    await expect(doConfirm({ holdId: 'h1', userId: 'u1', paymentToken: 'tok_ok' })).rejects.toThrow(
      HoldExpiredError,
    );
  });

  it('throws HoldNotActiveError for a non-active, non-expired hold', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { ...activeHold, status: 'CONFIRMED' } });
    await expect(doConfirm({ holdId: 'h1', userId: 'u1', paymentToken: 'tok_ok' })).rejects.toThrow(
      HoldNotActiveError,
    );
  });

  it('throws HoldNotReadyError when the workflow has not stored a task token yet', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { ...activeHold, taskToken: undefined } });
    await expect(doConfirm({ holdId: 'h1', userId: 'u1', paymentToken: 'tok_ok' })).rejects.toThrow(
      HoldNotReadyError,
    );
  });

  it('charges payment and signals success on a successful payment', async () => {
    ddbMock.on(GetCommand).resolves({ Item: activeHold });
    ddbMock.on(UpdateCommand).resolves({});
    sfnMock.on(SendTaskSuccessCommand).resolves({});

    const result = await doConfirm({ holdId: 'h1', userId: 'u1', paymentToken: 'tok_ok' });
    expect(result).toEqual({ holdId: 'h1', status: 'CONFIRMING', statusUrl: '/holds/h1' });
    expect(sfnMock).toHaveReceivedCommandWith(SendTaskSuccessCommand, { taskToken: 'token' });
  });

  it('signals payment failure when the mock payment declines', async () => {
    ddbMock.on(GetCommand).resolves({ Item: activeHold });
    ddbMock.on(UpdateCommand).resolves({});
    sfnMock.on(SendTaskFailureCommand).resolves({});

    const result = await doConfirm({ holdId: 'h1', userId: 'u1', paymentToken: 'tok_fail' });
    expect(result.status).toBe('CONFIRMING');
    expect(sfnMock).toHaveReceivedCommandWith(SendTaskFailureCommand, {
      taskToken: 'token',
      error: 'PaymentFailed',
    });
  });

  it('refunds and throws HoldExpiredError when the hold times out during confirmation', async () => {
    ddbMock.on(GetCommand).resolves({ Item: activeHold });
    ddbMock.on(UpdateCommand).resolves({});
    const timeoutError = new Error('task timed out');
    timeoutError.name = 'TaskTimedOut';
    sfnMock.on(SendTaskSuccessCommand).rejects(timeoutError);

    await expect(doConfirm({ holdId: 'h1', userId: 'u1', paymentToken: 'tok_ok' })).rejects.toThrow(
      HoldExpiredError,
    );
  });
});
