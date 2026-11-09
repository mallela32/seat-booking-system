import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { activeHoldCondition } from '../domain/hold-transitions';
import { HoldEntity } from '../domain/types';
import { HoldNotActiveError } from '../shared/errors';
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

  /** Called by the StoreTaskTokenAndWait workflow step, conditional on the hold still being ACTIVE. */
  async storeTaskToken(holdId: string, executionArn: string, taskToken: string): Promise<void> {
    await this.updateIfActive(holdId, 'SET executionArn = :executionArn, taskToken = :taskToken', {
      ':executionArn': executionArn,
      ':taskToken': taskToken,
    });
  }

  /** ACTIVE -> CONFIRMING, so a hold can only be confirmed once. */
  async setConfirming(holdId: string): Promise<void> {
    await this.updateIfActive(holdId, 'SET #status = :confirming', { ':confirming': 'CONFIRMING' });
  }

  private async updateIfActive(
    holdId: string,
    updateExpression: string,
    values: Record<string, unknown>,
  ): Promise<void> {
    const condition = activeHoldCondition();
    try {
      await this.doc.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: holdKey(holdId),
          UpdateExpression: updateExpression,
          ConditionExpression: condition.expression,
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: { ...condition.values, ...values },
        }),
      );
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) throw new HoldNotActiveError(holdId);
      throw err;
    }
  }
}
