import { describe, expect, it } from 'vitest';
import { passkeyShownName } from './own-passkeys';

describe('The name an own passkey is shown by', () => {
  it('is its own, else the device of a key stored before names, else none', () => {
    expect(passkeyShownName({ name: 'Mine', device: 'iPhone · Safari' })).toBe('Mine');
    expect(passkeyShownName({ name: null, device: 'iPhone · Safari' })).toBe('iPhone · Safari');
    expect(passkeyShownName({ name: null, device: null })).toBeNull();
    expect(passkeyShownName({ name: null })).toBeNull();
    expect(passkeyShownName({})).toBeNull();
  });
});
