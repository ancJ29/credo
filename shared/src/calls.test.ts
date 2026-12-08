import { describe, expect, it } from 'vitest';
import { BUDGET_MARGIN_MS, CALL_WAIT_MS, FUNCTION_LIMIT_MS } from './calls';

describe('the wait for a call', () => {
  it('outlasts the function by the network margin and no more', () => {
    expect(FUNCTION_LIMIT_MS).toBe(10_000);
    expect(CALL_WAIT_MS).toBe(15_000);
  });

  it('keeps two seconds of the function for the back end, which a call’s budget is cut short by', () => {
    expect(BUDGET_MARGIN_MS).toBe(2_000);
    expect(FUNCTION_LIMIT_MS - BUDGET_MARGIN_MS).toBe(8_000);
  });
});
