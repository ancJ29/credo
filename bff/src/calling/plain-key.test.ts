import { plainKeySchema } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { plainKeyFrom } from './plain-key';

describe('the plain key of an environment', () => {
  it('is the same for the same secret and another for another secret', () => {
    expect(plainKeyFrom('a secret of one')).toBe(plainKeyFrom('a secret of one'));
    expect(plainKeyFrom('a secret of one')).not.toBe(plainKeyFrom('a secret of two'));
  });

  it('is 64 hex characters and does not hold the secret', () => {
    const secret = 'ab'.repeat(32);
    const key = plainKeyFrom(secret);
    expect(plainKeySchema.safeParse(key).success).toBe(true);
    expect(key).not.toBe(secret);
    expect(key).not.toContain(secret);
  });

  it('is none for an empty secret', () => {
    expect(plainKeyFrom('')).toBeUndefined();
  });
});
