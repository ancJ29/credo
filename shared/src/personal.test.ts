import { describe, expect, it } from 'vitest';
import { PERSONAL_MARK, personalSentTo, personalVersion, withoutPersonal } from './personal';
import { copyQuerySchema, STAFF_COPY_TAGS } from './wire';

const ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const root = { root: true, permissions: {} };
const seeing = { root: false, permissions: { 'staff.canSeePersonal': true } };
const blind = { root: false, permissions: { 'staff.canView': true } };

const person = {
  id: 'a',
  code: 'EMP-1',
  name: 'Mai Linh',
  personal: { idCard: '000100000009', address: 'somewhere' },
  extra: { phone: '1' },
};
const { personal: _items, ...shorn } = person;

describe('Who is sent the personal items', () => {
  it('is who holds staff.canSeePersonal and the root, and nobody else', () => {
    expect(personalSentTo(root)).toBe(true);
    expect(personalSentTo(seeing)).toBe(true);
    expect(personalSentTo(blind)).toBe(false);
  });

  it('takes the items off a person however deep: in a copy, a write’s answer and a conflict’s current record', () => {
    const copy = {
      version: 'v',
      data: { setup: {}, people: [{ employee: person, version: 'v' }] },
    };
    const write = { employee: person, copy: { before: ULID, after: ULID } };
    const conflict = { error: 'Conflict', current: { employee: person } };
    expect(withoutPersonal(copy, false).data.people[0].employee).toEqual(shorn);
    expect(withoutPersonal(write, false).employee).toEqual(shorn);
    expect(withoutPersonal(conflict, false).current.employee).toEqual(shorn);
    expect(JSON.stringify(withoutPersonal([copy, write, conflict], false))).not.toContain(
      person.personal.idCard,
    );
    // never changed in place
    expect(copy.data.people[0].employee).toBe(person);
    expect(person.personal.idCard).toBe('000100000009');
  });

  it('gives a full sight the value itself, and leaves what holds no person as it was', () => {
    const answer = { employee: person };
    expect(withoutPersonal(answer, true)).toBe(answer);
    const other = { records: [{ code: 'C-1', name: 'Shop', price: 1 }], count: 1, at: null };
    expect(withoutPersonal(other, false)).toEqual(other);
    // a setting's switches and a key that is no person's are kept
    expect(withoutPersonal({ fields: { idCard: true }, personal: 'x' }, false)).toEqual({
      fields: { idCard: true },
      personal: 'x',
    });
  });

  it('marks the staff copy’s version for who is not sent them, a version the wire reads', () => {
    const version = `${`${ULID}.`.repeat(STAFF_COPY_TAGS)}build-1`;
    expect(personalVersion(version, true)).toBe(version);
    expect(personalVersion(version, false)).toBe(`${version}.${PERSONAL_MARK}`);
    for (const one of [version, `${version}.${PERSONAL_MARK}`]) {
      expect(copyQuerySchema.safeParse({ version: one }).success).toBe(true);
    }
    expect(copyQuerySchema.safeParse({ version: `${version}.x` }).success).toBe(false);
    expect(copyQuerySchema.safeParse({ version: `${version}.p.p` }).success).toBe(false);
  });
});
