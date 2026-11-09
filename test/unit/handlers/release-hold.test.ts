import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { SendTaskFailureCommand, SFNClient } from '@aws-sdk/client-sfn';
import { doRelease } from '../../../src/handlers/api/release-hold';
import { ForbiddenError, HoldNotActiveError, HoldNotReadyError, NotFoundError } from '../../../src/shared/errors';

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

describe('doRelease', () => {
  it('throws NotFoundError for a missing hold', async () => {
    ddbMock.on(GetCommand).resolves({});
    await expect(doRelease({ holdId: 'h1', userId: 'u1' })).rejects.toThrow(NotFoundError);
  });

  it('throws ForbiddenError when the caller is not the hold owner', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { ...activeHold, userId: 'other' } });
    await expect(doRelease({ holdId: 'h1', userId: 'u1' })).rejects.toThrow(ForbiddenError);
  });

  it('throws HoldNotActiveError for a hold that is not active', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { ...activeHold, status: 'CONFIRMED' } });
    await expect(doRelease({ holdId: 'h1', userId: 'u1' })).rejects.toThrow(HoldNotActiveError);
  });

  it('throws HoldNotReadyError when the workflow has not stored a task token yet', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { ...activeHold, taskToken: undefined } });
    await expect(doRelease({ holdId: 'h1', userId: 'u1' })).rejects.toThrow(HoldNotReadyError);
  });

  it('is idempotent for an already-released hold', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { ...activeHold, status: 'RELEASED' } });
    const result = await doRelease({ holdId: 'h1', userId: 'u1' });
    expect(result).toEqual({ holdId: 'h1', status: 'RELEASED' });
    expect(sfnMock).not.toHaveReceivedCommand(SendTaskFailureCommand);
  });

  it('signals the workflow to release an active hold', async () => {
    ddbMock.on(GetCommand).resolves({ Item: activeHold });
    sfnMock.on(SendTaskFailureCommand).resolves({});

    const result = await doRelease({ holdId: 'h1', userId: 'u1' });
    expect(result).toEqual({ holdId: 'h1', status: 'ACTIVE' });
    expect(sfnMock).toHaveReceivedCommandWith(SendTaskFailureCommand, {
      taskToken: 'token',
      error: 'UserReleased',
    });
  });

  it('tolerates signalling a task that already resolved', async () => {
    ddbMock.on(GetCommand).resolves({ Item: activeHold });
    const err = new Error('task does not exist');
    err.name = 'TaskDoesNotExist';
    sfnMock.on(SendTaskFailureCommand).rejects(err);

    await expect(doRelease({ holdId: 'h1', userId: 'u1' })).resolves.toEqual({
      holdId: 'h1',
      status: 'ACTIVE',
    });
  });
});
