describe('docClient module', () => {
  it('constructs without a custom endpoint when DYNAMODB_ENDPOINT is unset', async () => {
    jest.resetModules();
    const original = process.env.DYNAMODB_ENDPOINT;
    delete process.env.DYNAMODB_ENDPOINT;
    try {
      await expect(import('../../../src/repositories/dynamo-client')).resolves.toBeDefined();
    } finally {
      process.env.DYNAMODB_ENDPOINT = original;
    }
  });
});
