import { describe, expect, it } from 'vitest';
import { until } from './until-support';

describe('until', () => {
  it('returns as soon as the condition holds, asked again after each wait', async () => {
    let asked = 0;

    await until(() => ++asked === 3, 1);

    expect(asked).toBe(3);
  });

  it('throws where the condition still does not hold past its bound, instead of waiting on', async () => {
    await expect(until(() => false, 1, 20)).rejects.toThrow('did not hold within 20 ms');
  });
});
