import { activeHoldCondition } from '../../../src/domain/hold-transitions';

describe('activeHoldCondition', () => {
  it('builds a condition expression keyed on ACTIVE status', () => {
    const { expression, values } = activeHoldCondition();
    expect(expression).toContain(':active');
    expect(values[':active']).toBe('ACTIVE');
  });
});
