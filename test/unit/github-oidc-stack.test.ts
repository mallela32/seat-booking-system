import { App } from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { GithubOidcStack } from '../../lib/github-oidc-stack';

describe('GithubOidcStack', () => {
  const template = Template.fromStack(
    new GithubOidcStack(new App(), 'TestGithubOidcStack', {
      env: { account: '123456789012', region: 'ap-south-1' },
      githubRepo: 'someuser/seat-booking-system',
      githubEnvironment: 'dev',
    }),
  );

  it('creates a GitHub Actions OIDC provider', () => {
    template.hasResourceProperties('Custom::AWSCDKOpenIdConnectProvider', {
      ClientIDList: ['sts.amazonaws.com'],
      Url: 'https://token.actions.githubusercontent.com',
    });
  });

  it('creates a deploy role trusted only by the configured repo and environment', () => {
    template.hasResourceProperties('AWS::IAM::Role', {
      RoleName: 'seat-booking-system-github-deploy',
      AssumeRolePolicyDocument: {
        Statement: [
          {
            Action: 'sts:AssumeRoleWithWebIdentity',
            Condition: {
              StringLike: {
                'token.actions.githubusercontent.com:sub':
                  'repo:someuser/seat-booking-system:environment:dev',
              },
            },
          },
        ],
      },
    });
  });

  it('scopes the role to assuming only the CDK bootstrap roles', () => {
    template.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: [
          {
            Action: 'sts:AssumeRole',
            Resource: [
              'arn:aws:iam::123456789012:role/cdk-hnb659fds-deploy-role-123456789012-ap-south-1',
              'arn:aws:iam::123456789012:role/cdk-hnb659fds-file-publishing-role-123456789012-ap-south-1',
              'arn:aws:iam::123456789012:role/cdk-hnb659fds-lookup-role-123456789012-ap-south-1',
            ],
          },
        ],
      },
    });
  });
});
