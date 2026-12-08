import { describe, expect, it } from 'vitest';
import { deviceIdSchema } from './records';
import { SEED_DEVICE, STACK_ENV } from './env';

describe('the stack environment names', () => {
  it('are the twelve the stack and demo hand over, each key its own name', () => {
    // pinned as literals on purpose: a test that read the object would follow it to any value
    expect(Object.keys(STACK_ENV).sort()).toEqual(
      [
        'CREDO_AUDIT',
        'CREDO_CLIENT_CODE',
        'CREDO_COPIES',
        'CREDO_OPERATOR_HANDLE',
        'CREDO_OPERATOR_LINK',
        'CREDO_OPERATOR_NAME',
        'CREDO_OPERATOR_PASSKEY',
        'CREDO_PEOPLE',
        'CREDO_ROOT_NAME',
        'CREDO_ROOT_PASSWORD',
        'CREDO_SEED_URL',
        'CREDO_URL',
      ].sort(),
    );
    for (const [key, name] of Object.entries(STACK_ENV)) expect(name).toBe(key);
  });
});

describe('the seed device', () => {
  it('is a device id the sessions accept, pinned as a literal', () => {
    expect(SEED_DEVICE).toBe('device-walk-seed');
    expect(deviceIdSchema.safeParse(SEED_DEVICE).success).toBe(true);
  });
});
