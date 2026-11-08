#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { ApiStack } from '../lib/api-stack';
import { BudgetStack } from '../lib/budget-stack';
import { DataStack } from '../lib/data-stack';

const app = new App();
const env = { region: 'ap-south-1' };

const dataStack = new DataStack(app, 'DataStack', { env });

new ApiStack(app, 'ApiStack', {
  env,
  table: dataStack.table,
  idempotencyTable: dataStack.idempotencyTable,
  holdTtlSeconds: Number(app.node.tryGetContext('holdTtlSeconds')) || 300,
});

// Placeholder values are used until the owner supplies real ones via cdk context.
const limit = Number(app.node.tryGetContext('budgetMonthlyLimitUsd'));
const email = String(app.node.tryGetContext('budgetAlertEmail'));

new BudgetStack(app, 'BudgetStack', {
  env,
  monthlyLimitUsd: Number.isFinite(limit) ? limit : 1,
  alertEmail: email.includes('@') ? email : 'placeholder@example.com',
});
