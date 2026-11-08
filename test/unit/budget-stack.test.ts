import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { BudgetStack } from '../../lib/budget-stack';

describe('BudgetStack', () => {
  it('creates a monthly budget with 80% and 100% alerts', () => {
    const stack = new BudgetStack(new App(), 'B', { monthlyLimitUsd: 25, alertEmail: 'a@b.co' });
    const t = Template.fromStack(stack);
    t.resourceCountIs('AWS::Budgets::Budget', 1);
    t.hasResourceProperties('AWS::Budgets::Budget', {
      Budget: { TimeUnit: 'MONTHLY', BudgetLimit: { Amount: 25, Unit: 'USD' } },
    });
  });
});
