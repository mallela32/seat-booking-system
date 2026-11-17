import { Duration, Stack, StackProps } from 'aws-cdk-lib';
import * as iam from 'aws-cdk-lib/aws-iam';
import { Construct } from 'constructs';

export interface GithubOidcStackProps extends StackProps {
  /** e.g. "someuser/seat-booking-system" */
  githubRepo: string;
  /** The GitHub Actions environment the deploy workflow runs under (see .github/workflows). */
  githubEnvironment: string;
  /** CDK bootstrap qualifier; 'hnb659fds' is the CDK CLI default and only needs changing if this account was bootstrapped with --qualifier. */
  cdkQualifier?: string;
}

/**
 * One-time, owner-run setup — deploy this stack once with your own AWS credentials, not from
 * CI (nothing can deploy the role that lets CI deploy). It creates the GitHub Actions OIDC
 * trust and a role the "Deploy to dev" workflow assumes, with no long-lived AWS access keys
 * anywhere. After deploying, put the role's ARN (from this stack's output) into the repository
 * as the `AWS_DEPLOY_ROLE_ARN` Actions variable.
 *
 * The role itself is deliberately narrow: it can only `sts:AssumeRole` the CDK bootstrap roles
 * this account already has from `cdk bootstrap` (deploy/file-publishing/lookup). Those bootstrap
 * roles are what actually have permission to create/update the app's stacks — this role never
 * holds broad AWS permissions of its own.
 *
 * TODO(owner): if a GitHub Actions OIDC provider (`token.actions.githubusercontent.com`)
 * already exists in this AWS account — common if any other project here uses GitHub OIDC —
 * deploying this stack fails, because only one such provider is allowed per account. Replace
 * `new iam.OpenIdConnectProvider(...)` below with
 * `iam.OpenIdConnectProvider.fromOpenIdConnectProviderArn(this, 'GithubOidc', '<existing arn>')`
 * in that case.
 */
export class GithubOidcStack extends Stack {
  constructor(scope: Construct, id: string, props: GithubOidcStackProps) {
    super(scope, id, props);

    const provider = new iam.OpenIdConnectProvider(this, 'GithubOidc', {
      url: 'https://token.actions.githubusercontent.com',
      clientIds: ['sts.amazonaws.com'],
    });

    const deployRole = new iam.Role(this, 'DeployRole', {
      roleName: 'seat-booking-system-github-deploy',
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.FederatedPrincipal(
        provider.openIdConnectProviderArn,
        {
          StringEquals: { 'token.actions.githubusercontent.com:aud': 'sts.amazonaws.com' },
          StringLike: {
            'token.actions.githubusercontent.com:sub': `repo:${props.githubRepo}:environment:${props.githubEnvironment}`,
          },
        },
        'sts:AssumeRoleWithWebIdentity',
      ),
    });

    const qualifier = props.cdkQualifier ?? 'hnb659fds';
    const bootstrapRoleArns = ['deploy-role', 'file-publishing-role', 'lookup-role'].map(
      (role) => `arn:aws:iam::${this.account}:role/cdk-${qualifier}-${role}-${this.account}-${this.region}`,
    );
    deployRole.addToPolicy(
      new iam.PolicyStatement({ actions: ['sts:AssumeRole'], resources: bootstrapRoleArns }),
    );
  }
}
