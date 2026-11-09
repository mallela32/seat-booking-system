import { charge, refund, PaymentDeclinedError } from '../../../src/payment/payment-service';

describe('charge', () => {
  it('succeeds with a generated paymentId for a non-fail token', async () => {
    const result = await charge('tok_ok');
    expect(result.paymentId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('declines tok_fail', async () => {
    await expect(charge('tok_fail')).rejects.toThrow(PaymentDeclinedError);
  });
});

describe('refund', () => {
  it('resolves without error', async () => {
    await expect(refund('p1')).resolves.toBeUndefined();
  });
});
