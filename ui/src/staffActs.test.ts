import type { UserView } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { actsOf, personActs } from './staffActs';

const fields = { qr: true, email: true, passkey: true } as Parameters<typeof actsOf>[2];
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
      invite: true,
      email: true,
      passkeys: true,
      switch: true,
      delete: true,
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
      invite: false,
      email: false,
      passkeys: false,
      switch: true,
      delete: true,
    });
    expect(actsOf(holder('staff.canEdit'), { archived: false }, fields)).toEqual({
      edit: true,
      password: false,
      code: false,
      qr: false,
      invite: false,
      email: false,
      passkeys: false,
      switch: false,
      delete: false,
    });
    expect(actsOf(holder('staff.canDelete'), { archived: false }, fields).switch).toBe(true);
    expect(actsOf(holder(), { archived: false }, fields).edit).toBe(false);
  });
});

describe('personActs', () => {
  const person = { archived: false, extra: { phone: '0903 111 005' }, email: null };
  const keys = ['switch', 'call', 'email', 'qr', 'delete'] as const;
  const drawn = (...of: Parameters<typeof personActs>) =>
    personActs(...of).map(({ key, label }) => [key, label]);

  it('gives the acts asked for in the order asked, each by its words, and leaves out one the user may not do', () => {
    expect(drawn(root, person, fields, keys)).toEqual([
      ['switch', 'person.switchOff'],
      ['call', 'staff.call'],
      ['email', 'person.emailAdd'],
      ['qr', 'person.openQr'],
      ['delete', 'person.delete'],
    ]);
    expect(drawn(holder('staff.canDelete'), person, fields, keys)).toEqual([
      ['switch', 'person.switchOff'],
      ['call', 'staff.call'],
    ]);
  });

  it('words an act by the person as they stand: a locked one is unlocked and no danger, one with an email changes it, one with no number is not called', () => {
    const [lock] = personActs(root, person, fields, ['switch']);
    expect(lock.danger).toBe(true);
    const [unlock] = personActs(root, { ...person, archived: true }, fields, ['switch']);
    expect([unlock.label, unlock.danger]).toEqual(['person.switchOn', undefined]);
    const held = { ...person, email: 'a@b.vn' };
    expect(drawn(root, held, fields, ['email'])).toEqual([['email', 'person.emailChange']]);
    expect(personActs(root, person, fields, ['call'])[0].href).toBe('tel:0903111005');
    expect(personActs(root, { ...person, extra: {} }, fields, ['call'])).toEqual([]);
  });

  it('offers nothing of the company’s owner but the edit, the code and the email', () => {
    const owner = { ...person, owner: true as const };
    const every = [
      'edit',
      'invite',
      'qr',
      'password',
      'code',
      'email',
      'passkeys',
      'switch',
      'delete',
    ] as const;
    expect(personActs(root, owner, fields, every).map(({ key }) => key)).toEqual([
      'edit',
      'code',
      'email',
    ]);
  });
});
