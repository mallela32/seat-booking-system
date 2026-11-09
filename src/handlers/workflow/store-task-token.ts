import { loadConfig } from '../../shared/config';
import { docClient } from '../../repositories/dynamo-client';
import { HoldsRepository } from '../../repositories/holds-repository';

const config = loadConfig();
const holdsRepository = new HoldsRepository(docClient, config.tableName);

export interface StoreTaskTokenInput {
  holdId: string;
  executionArn: string;
  taskToken: string;
}

export const handler = async (event: StoreTaskTokenInput): Promise<void> => {
  await holdsRepository.storeTaskToken(event.holdId, event.executionArn, event.taskToken);
};
