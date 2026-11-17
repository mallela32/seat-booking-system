#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { ApiStack } from '../lib/api-stack';
import { BudgetStack } from '../lib/budget-stack';
import { DataStack } from '../lib/data-stack';
import { GithubOidcStack } from '../lib/github-oidc-stack';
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

// One-time, owner-run setup — see the comment in lib/github-oidc-stack.ts. Never deployed by
// CI; deploy once by hand, then put the DeployRole's ARN into the AWS_DEPLOY_ROLE_ARN Actions
// variable so .github/workflows/deploy-dev.yml can assume it.
new GithubOidcStack(app, 'GithubOidcStack', {
  env,
  githubRepo: String(app.node.tryGetContext('githubRepo') ?? 'mallela32/seat-booking-system'),
  githubEnvironment: String(app.node.tryGetContext('githubEnvironment') ?? 'dev'),
});
