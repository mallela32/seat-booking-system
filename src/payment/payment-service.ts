import { randomUUID } from 'crypto';

export class PaymentDeclinedError extends Error {
  constructor() {
    super('Payment declined');
    this.name = new.target.name;
  }
}

export interface PaymentResult {
  paymentId: string;
}

/** Mock payment gateway. `tok_fail` always declines; any other non-empty token succeeds. */
export async function charge(paymentToken: string): Promise<PaymentResult> {
  if (paymentToken === 'tok_fail') throw new PaymentDeclinedError();
  return { paymentId: randomUUID() };
}

export async function refund(paymentId: string): Promise<void> {
  void paymentId;
}
