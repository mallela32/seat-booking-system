import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { HoldEntity } from '../domain/types';
import { holdKey } from './keys';

export class HoldsRepository {
  constructor(
    private readonly doc: DynamoDBDocumentClient,
    private readonly tableName: string,
  ) {}

  async getHold(holdId: string): Promise<HoldEntity | undefined> {
    const result = await this.doc.send(
      new GetCommand({ TableName: this.tableName, Key: holdKey(holdId) }),
    );
    return result.Item as HoldEntity | undefined;
  }
}
