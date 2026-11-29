import type { UserView } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { actsOf } from './staffActs';

const fields = { qr: true, email: true } as Parameters<typeof actsOf>[2];
const root: UserView = { name: 'root', root: true, permissions: {} };
const holder = (...ids: string[]): UserView => ({
  name: 'Lan',
  root: false,
  permissions: Object.fromEntries(ids.map((id) => [id, true])),
});

describe('actsOf', () => {
  it('gives the root every act on a person working, the QR code only while the company keeps it', () => {
    expect(actsOf(root, { archived: false }, fields)).toEqual({
      edit: true,
      password: true,
      code: true,
      qr: true,
      email: true,
      switch: true,
    });
    expect(actsOf(root, { archived: false }, { qr: false } as typeof fields).qr).toBe(false);
    expect(actsOf(root, { archived: false }, { email: false } as typeof fields).email).toBe(false);
  });

  it('gives a person who left only switching back on, and the root’s acts to no one else', () => {
    expect(actsOf(root, { archived: true }, fields)).toEqual({
      edit: false,
      password: false,
      code: false,
      qr: false,
      email: false,
      switch: true,
    });
    expect(actsOf(holder('staff.canEdit'), { archived: false }, fields)).toEqual({
      edit: true,
      password: false,
      code: false,
      qr: false,
      email: false,
      switch: false,
    });
    expect(actsOf(holder('staff.canDelete'), { archived: false }, fields).switch).toBe(true);
    expect(actsOf(holder(), { archived: false }, fields).edit).toBe(false);
  });
});
