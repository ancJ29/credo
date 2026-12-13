import { sha256Hex, signUpKeyHashSchema, signUpSecretSchema } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { makeSignUpKey } from './signUpKey';

describe('the key a sign-up leaves on the phone', () => {
  it('is a secret of 43 safe characters and the SHA-256 hex of it, new each time', async () => {
    const first = await makeSignUpKey();
    const second = await makeSignUpKey();

    expect(signUpSecretSchema.safeParse(first.secret).success).toBe(true);
    expect(first.secret).toHaveLength(43);
    expect(signUpKeyHashSchema.safeParse(first.hash).success).toBe(true);
    expect(first.hash).toBe(await sha256Hex(first.secret));
    expect(second.secret).not.toBe(first.secret);
    expect(second.hash).not.toBe(first.hash);
    expect(first.hash).not.toContain(first.secret);
  });
});
