import { describe, expect, it } from 'vitest';
import { CALL_WAIT_MS, FUNCTION_LIMIT_MS } from './calls';

describe('the wait for a call', () => {
  it('outlasts the function by the network margin and no more', () => {
    expect(FUNCTION_LIMIT_MS).toBe(10_000);
    expect(CALL_WAIT_MS).toBe(15_000);
  });
});
