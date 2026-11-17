# CI/CD

## `.github/workflows/ci.yml` — on every PR and push to `main`

Installs dependencies, then runs `lint`, `typecheck`, `test:coverage` (unit tests with the
coverage thresholds from `jest.config.js`), and `synth` (`cdk synth` across all stacks). Nothing
in this workflow touches AWS — it needs no credentials and never deploys anything.

## `.github/workflows/deploy-dev.yml` — manual only

A `workflow_dispatch`-triggered deploy to the `dev` AWS environment, authenticated via GitHub's
OIDC identity (no long-lived AWS access keys stored anywhere). It deploys `DataStack`,
`WorkflowStack`, `ApiStack` and `BudgetStack` — **not** `StreamingStack`, which needs its own
separate, cost-approved deploy (see the TODO in `lib/streaming-stack.ts`) and is never included
in an automated workflow.

### One-time setup (do this once, by hand, with your own AWS credentials)

The deploy workflow needs an IAM role it can assume via OIDC. Nothing can create that role from
inside CI itself — you have to deploy it yourself first:

1. Make sure this AWS account has been bootstrapped for CDK: `npx cdk bootstrap`.
2. Deploy the OIDC trust and the deploy role:
   ```
   npx cdk deploy GithubOidcStack -c githubRepo=<your-github-owner>/seat-booking-system
   ```
   If this account already has a GitHub Actions OIDC provider (from another project), see the
   TODO at the top of `lib/github-oidc-stack.ts` before running this.
3. Take the deployed role's ARN (`aws iam get-role --role-name seat-booking-system-github-deploy
   --query Role.Arn`) and add it to the GitHub repository as an **Actions variable** named
   `AWS_DEPLOY_ROLE_ARN` (Settings → Secrets and variables → Actions → Variables). It isn't
   sensitive — it's just an ARN — but a secret works too if you'd rather.
4. Create a `dev` environment under Settings → Environments if one doesn't already exist (the
   workflow targets it with `environment: dev`), optionally with required reviewers so a deploy
   needs manual approval before it runs.
5. Run the workflow from the Actions tab (`Deploy to dev` → `Run workflow`).

The deploy role itself only has permission to assume this account's CDK bootstrap roles
(`cdk-hnb659fds-deploy-role-*`, `-file-publishing-role-*`, `-lookup-role-*`) — those bootstrap
roles are what actually carry the permissions `cdk deploy` needs, so the GitHub-facing role stays
narrow regardless of how much the app's stacks grow.

## Coverage

`npm run test:coverage` enforces `coverageThreshold` in `jest.config.js`: at least 80%
statements/branches/functions/lines on `src/domain/**` and `src/repositories/**`. Everything
else is reported but not gated yet.
