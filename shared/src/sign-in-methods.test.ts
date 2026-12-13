import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import {
  clientSignInMethodsReplySchema,
  clientSignInMethodsRoute,
  saveClientSignInMethodsRequestSchema,
  STARTING_SIGN_IN_METHODS,
  signInMethodsIsValid,
  signInMethodsSchema,
  servedSetupOf,
  EVERY_SIGN_IN_METHOD,
} from './sign-in-methods';
import { NO_SWITCHES } from './fields';
import type { StoredStaffSetup } from './staff';

const ALL = EVERY_SIGN_IN_METHOD;
const NONE = { code: false, email: false, qr: false, passkey: false };
const TAG = demoId(99);
const setup: StoredStaffSetup = { departments: [], positions: [], extra: {} };

describe('sign-in methods', () => {
  it('a company the app makes starts with code and password and the QR switch, which covers the invitation link', () => {
    expect(STARTING_SIGN_IN_METHODS).toEqual({ ...NONE, code: true, qr: true });
    expect(signInMethodsIsValid(STARTING_SIGN_IN_METHODS)).toBe(true);
  });

  it('a save with none ticked is refused, and code and password may go off while another stays on', () => {
    expect(signInMethodsIsValid(NONE)).toBe(false);
    expect(signInMethodsIsValid({ ...NONE, passkey: true })).toBe(true);
    expect(signInMethodsIsValid({ ...ALL, code: false })).toBe(true);
    expect(signInMethodsIsValid({ ...NONE, email: true })).toBe(true);
    expect(signInMethodsIsValid({ ...NONE, qr: true })).toBe(true);
    const refused = saveClientSignInMethodsRequestSchema.safeParse({
      methods: NONE,
      version: TAG,
    });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues[0]?.path).toEqual(['methods']);
    expect(
      saveClientSignInMethodsRequestSchema.safeParse({
        methods: { ...NONE, email: true },
        version: TAG,
      }).success,
    ).toBe(true);
    expect(
      saveClientSignInMethodsRequestSchema.safeParse({ methods: ALL, version: 'x' }).success,
    ).toBe(false);
    expect(
      saveClientSignInMethodsRequestSchema.safeParse({ methods: ALL, version: TAG, extra: 1 })
        .success,
    ).toBe(false);
    // a company is made with its methods, so no save is a first one
    expect(
      saveClientSignInMethodsRequestSchema.safeParse({ methods: ALL, version: null }).success,
    ).toBe(false);
  });

  it('the setup is served with the operator’s switches and the methods’ email, QR and passkey, never code', () => {
    const served = servedSetupOf(
      setup,
      { ...NO_SWITCHES, avatar: true },
      { code: false, email: false, qr: true, passkey: false },
    );
    expect(served).toEqual({
      ...setup,
      fields: { ...NO_SWITCHES, avatar: true, email: false, qr: true, passkey: false },
    });
  });

  it('holds the shapes and the route', () => {
    expect(signInMethodsSchema.safeParse(ALL).success).toBe(true);
    expect(signInMethodsSchema.safeParse({ ...ALL, fax: true }).success).toBe(false);
    expect(signInMethodsSchema.safeParse({ code: true }).success).toBe(false);
    expect(clientSignInMethodsRoute('acme-vn')).toBe(
      '/api/operator/clients/acme-vn/sign-in-methods',
    );
    expect(clientSignInMethodsReplySchema.safeParse({ methods: ALL, version: TAG }).success).toBe(
      true,
    );
    expect(clientSignInMethodsReplySchema.safeParse({ methods: ALL, version: null }).success).toBe(
      false,
    );
  });
});
