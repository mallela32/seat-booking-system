import { ConditionExpression } from './conditions';

/** Condition for ACTIVE -> CONFIRMING, or storing the workflow task token on an ACTIVE hold. */
export function activeHoldCondition(): ConditionExpression {
  return {
    expression: '#status = :active',
    values: { ':active': 'ACTIVE' },
  };
}
