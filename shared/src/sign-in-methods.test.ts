import { describe, expect, it } from 'vitest';
import {
  clientSignInMethodsConflictSchema,
  clientSignInMethodsReplySchema,
  clientSignInMethodsRoute,
  saveClientSignInMethodsRequestSchema,
  STARTING_SIGN_IN_METHODS,
  signInMethodsIsValid,
  signInMethodsOf,
  signInMethodsSchema,
  withSignInMethods,
} from './sign-in-methods';
import type { StaffSetup } from './staff';

const ALL = { code: true, email: true, qr: true, passkey: true };
const NONE = { code: false, email: false, qr: false, passkey: false };
const TAG = 'a'.repeat(64);
const setup: StaffSetup = { departments: [], positions: [], extra: {} };

describe('sign-in methods', () => {
  it('a company with no record reads code on and the stored switches; a record reads as saved', () => {
    expect(signInMethodsOf(null, {})).toEqual(ALL);
    expect(
      signInMethodsOf(null, {
        fields: { personalPhone: false, avatar: false, email: false, qr: false, passkey: true },
      }),
    ).toEqual({
      code: true,
      email: false,
      qr: false,
      passkey: true,
    });
    const record = { ...NONE, email: true };
    expect(
      signInMethodsOf(record, { fields: { personalPhone: false, avatar: false, email: false } }),
    ).toBe(record);
  });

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
      version: null,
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
      saveClientSignInMethodsRequestSchema.safeParse({ methods: ALL, version: null, extra: 1 })
        .success,
    ).toBe(false);
  });

  it('the served setup carries the methods’ email, QR and passkey, never code', () => {
    const served = withSignInMethods(
      { ...setup, fields: { avatar: true, personalPhone: false } },
      { code: false, email: false, qr: true, passkey: false },
    );
    expect(served.fields).toEqual({
      avatar: true,
      personalPhone: false,
      email: false,
      qr: true,
      passkey: false,
    });
    expect(served.fields).not.toHaveProperty('code');
    expect(withSignInMethods(setup, ALL).fields).toEqual({
      personalPhone: false,
      avatar: false,
      email: true,
      qr: true,
      passkey: true,
    });
  });

  it('holds the shapes and the route', () => {
    expect(signInMethodsSchema.safeParse(ALL).success).toBe(true);
    expect(signInMethodsSchema.safeParse({ ...ALL, fax: true }).success).toBe(false);
    expect(signInMethodsSchema.safeParse({ code: true }).success).toBe(false);
    expect(clientSignInMethodsRoute('acme-vn')).toBe(
      '/api/operator/clients/acme-vn/sign-in-methods',
    );
    expect(clientSignInMethodsReplySchema.safeParse({ methods: ALL, version: null }).success).toBe(
      true,
    );
    expect(clientSignInMethodsReplySchema.safeParse({ methods: ALL }).success).toBe(false);
    expect(
      clientSignInMethodsConflictSchema.safeParse({
        error: 'newer',
        current: { methods: ALL, version: TAG },
      }).success,
    ).toBe(true);
  });
});
