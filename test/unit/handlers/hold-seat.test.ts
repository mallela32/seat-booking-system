import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { doHold } from '../../../src/handlers/api/hold-seat';
import { NotFoundError } from '../../../src/shared/errors';

const ddbMock = mockClient(DynamoDBDocumentClient);
beforeEach(() => ddbMock.reset());

describe('doHold', () => {
  it('holds an existing seat', async () => {
    ddbMock.on(GetCommand).resolves({ Item: { seatId: 'A1', status: 'AVAILABLE' } });
    ddbMock.on(TransactWriteCommand).resolves({});

    const hold = await doHold({ eventId: 'e1', seatId: 'A1', userId: 'u1' });
    expect(hold).toMatchObject({ eventId: 'e1', seatId: 'A1', userId: 'u1', status: 'ACTIVE' });
  });

  it('throws NotFoundError for a missing seat', async () => {
    ddbMock.on(GetCommand).resolves({});
    await expect(doHold({ eventId: 'e1', seatId: 'missing', userId: 'u1' })).rejects.toThrow(NotFoundError);
  });
});
