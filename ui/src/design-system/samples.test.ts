import { describe, expect, it } from 'vitest';
import { NOTHING } from './samples';

describe('the samples', () => {
  it('the handler every sample is given does nothing and answers nothing', () => {
    expect(NOTHING()).toBeUndefined();
  });
});
