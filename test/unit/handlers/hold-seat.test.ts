import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { ExecutionAlreadyExists, SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import { doHold } from '../../../src/handlers/api/hold-seat';
import { NotFoundError } from '../../../src/shared/errors';

const ddbMock = mockClient(DynamoDBDocumentClient);
const sfnMock = mockClient(SFNClient);

beforeEach(() => {
  ddbMock.reset();
  sfnMock.reset();
});

describe('doHold', () => {
  it('holds an existing seat and starts the hold lifecycle workflow', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { seatId: 'A1', status: 'AVAILABLE' } });
    ddbMock.on(TransactWriteCommand).resolves({});
    sfnMock.on(StartExecutionCommand).resolves({ executionArn: 'arn:execution', startDate: new Date() });

    const hold = await doHold({ eventId: 'e1', seatId: 'A1', userId: 'u1' });
    expect(hold).toMatchObject({ eventId: 'e1', seatId: 'A1', userId: 'u1', status: 'ACTIVE' });
    expect(sfnMock).toHaveReceivedCommandWith(StartExecutionCommand, { name: hold.holdId });
  });

  it('throws NotFoundError for a missing seat', async () => {
    ddbMock.on(GetCommand).resolves({});
    await expect(doHold({ eventId: 'e1', seatId: 'missing', userId: 'u1' })).rejects.toThrow(NotFoundError);
  });

  it('still returns the hold if starting the workflow fails', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { seatId: 'A1', status: 'AVAILABLE' } });
    ddbMock.on(TransactWriteCommand).resolves({});
    sfnMock.on(StartExecutionCommand).rejects(new Error('boom'));

    const hold = await doHold({ eventId: 'e1', seatId: 'A1', userId: 'u1' });
    expect(hold.status).toBe('ACTIVE');
  });

  it('tolerates a duplicate StartExecution call (retried hold start)', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { seatId: 'A1', status: 'AVAILABLE' } });
    ddbMock.on(TransactWriteCommand).resolves({});
    sfnMock
      .on(StartExecutionCommand)
      .rejects(new ExecutionAlreadyExists({ message: 'already exists', $metadata: {} }));

    const hold = await doHold({ eventId: 'e1', seatId: 'A1', userId: 'u1' });
    expect(hold.status).toBe('ACTIVE');
  });
});
