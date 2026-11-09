import { App, Stack } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import { WorkflowStack } from '../../lib/workflow-stack';

describe('WorkflowStack', () => {
  const app = new App();
  const supportStack = new Stack(app, 'SupportStack');
  const table = new dynamodb.Table(supportStack, 'Table', {
    partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
  });

  const stack = new WorkflowStack(app, 'TestWorkflowStack', { table, holdTtlSeconds: 60 });
  const template = Template.fromStack(stack);

  it('creates a Standard state machine named HoldLifecycle', () => {
    template.hasResourceProperties('AWS::StepFunctions::StateMachine', {
      StateMachineName: 'HoldLifecycle',
      StateMachineType: 'STANDARD',
    });
  });

  it('creates the four workflow Lambda functions', () => {
    template.resourceCountIs('AWS::Lambda::Function', 4);
  });

  it('exposes the state machine for cross-stack grants', () => {
    expect(stack.stateMachine).toBeDefined();
  });
});
