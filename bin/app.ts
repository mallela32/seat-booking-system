#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { ApiStack } from '../lib/api-stack';
import { BudgetStack } from '../lib/budget-stack';
import { DataStack } from '../lib/data-stack';
import { StreamingStack } from '../lib/streaming-stack';
import { WorkflowStack } from '../lib/workflow-stack';

const app = new App();
const env = { region: 'ap-south-1' };
const holdTtlSeconds = Number(app.node.tryGetContext('holdTtlSeconds')) || 300;

const dataStack = new DataStack(app, 'DataStack', { env });

const workflowStack = new WorkflowStack(app, 'WorkflowStack', {
  env,
  table: dataStack.table,
  holdTtlSeconds,
});

new ApiStack(app, 'ApiStack', {
  env,
  table: dataStack.table,
  idempotencyTable: dataStack.idempotencyTable,
  holdTtlSeconds,
  stateMachine: workflowStack.stateMachine,
});

// Not deployed by default — see the TODO in lib/streaming-stack.ts. `cdk deploy StreamingStack`
// deploys it on its own, independent of the always-on stacks above.
new StreamingStack(app, 'StreamingStack', {
  env,
  table: dataStack.table,
  kafkaTopic: String(app.node.tryGetContext('kafkaTopic') ?? 'booking-events'),
});

// Placeholder values are used until the owner supplies real ones via cdk context.
const limit = Number(app.node.tryGetContext('budgetMonthlyLimitUsd'));
const email = String(app.node.tryGetContext('budgetAlertEmail'));

new BudgetStack(app, 'BudgetStack', {
  env,
  monthlyLimitUsd: Number.isFinite(limit) ? limit : 1,
  alertEmail: email.includes('@') ? email : 'placeholder@example.com',
});
