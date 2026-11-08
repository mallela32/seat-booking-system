import { mockClient } from 'aws-sdk-client-mock';
import 'aws-sdk-client-mock-jest';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { HoldsRepository } from '../../../src/repositories/holds-repository';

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
});
