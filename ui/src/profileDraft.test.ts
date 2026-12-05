import { type CustomField, staffConfig } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { NO_PERSONAL } from './parts/personalFields';
import { sectionOf, staffDraftRefused } from './profileDraft';

const age: CustomField = {
  key: 'age',
  label: { vi: 'Tuổi', en: 'Age' },
  kind: 'number',
  options: [],
  inList: false,
};
const draft = { phone: '0912345678', personalPhone: '', own: {}, personal: NO_PERSONAL };
const plain = staffConfig({});
const full = staffConfig({
  fields: { ...plain.fields, personalPhone: true, birthDate: true },
  customFields: [age],
});

describe('whether a save of a person is refused', () => {
  it('lets a draft that fits go, a phone of 10 digits included', () => {
    expect(staffDraftRefused(plain, draft, true)).toBe(false);
    expect(staffDraftRefused(plain, { ...draft, phone: '' }, true)).toBe(false);
  });

  it('refuses a phone that does not fit, and the second phone only where the company keeps it', () => {
    expect(staffDraftRefused(plain, { ...draft, phone: '123' }, true)).toBe(true);
    expect(staffDraftRefused(plain, { ...draft, personalPhone: '123' }, true)).toBe(false);
    expect(staffDraftRefused(full, { ...draft, personalPhone: '123' }, true)).toBe(true);
  });

  it('refuses a company’s own value that does not fit its kind, unless the person held it as it stands', () => {
    const typed = { ...draft, own: { age: 'old' } };
    expect(staffDraftRefused(full, typed, true)).toBe(true);
    expect(
      staffDraftRefused(full, typed, true, { own: { age: 'old' }, personal: NO_PERSONAL }),
    ).toBe(false);
  });

  it('refuses a personal item that does not fit only for who sees them', () => {
    const typed = { ...draft, personal: { ...NO_PERSONAL, birthDate: 'tomorrow' } };
    expect(staffDraftRefused(full, typed, true)).toBe(true);
    expect(staffDraftRefused(full, typed, false)).toBe(false);
  });
});

describe('the folded section that holds a key', () => {
  it('names the contacts, the note, the personal card and the own fields, and none for the basic card', () => {
    expect(
      ['phone', 'personalPhone', 'note', 'personal.address', 'own.size', 'name'].map(sectionOf),
    ).toEqual(['contacts', 'contacts', 'note', 'personal', 'own', null]);
  });
});
