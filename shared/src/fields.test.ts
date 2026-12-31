import { describe, expect, it } from 'vitest';
import {
  type CustomField,
  customFieldSchema,
  customFieldsSchema,
  DEFAULT_NUMBERING,
  dayIsValid,
  fieldKeyIsValid,
  fieldValueIsValid,
  fieldValueShown,
  fieldValueToStore,
  fieldValueToText,
  nextCode,
  numberIn,
  NO_FIELDS,
  numberingSchema,
  STAFF_FIELD_KINDS,
  staffFieldsSchema,
  WORD_LENGTH_MAX,
  WORDS_MAX,
  wordsOf,
  noteFieldsOf,
} from './fields';

const label = { vi: 'Nhãn', en: 'Label' };
const field = (kind: CustomField['kind'], more: Partial<CustomField> = {}): CustomField => ({
  key: 'k',
  label,
  kind,
  options: [],
  inList: false,
  ...more,
});
const choice = field('choice', {
  options: [
    { value: 'b2', label: { vi: 'Hạng B2', en: 'Class B2' } },
    { value: 'c', label: { vi: 'Hạng C', en: 'Class C' } },
  ],
});

describe('a company’s own fields', () => {
  it('A company’s own field’s key is 1 to 64 letters, digits and underscores, a letter first, unique, fixed once made, and never `phone`, `personalPhone`, `note` or `isDeleted`', () => {
    for (const good of ['a', 'licence', 'Plate_2', 'a'.repeat(64)]) {
      expect(fieldKeyIsValid(good), good).toBe(true);
    }
    for (const bad of ['', '1a', '_a', 'a-b', 'a b', 'đ', 'a'.repeat(65)]) {
      expect(fieldKeyIsValid(bad), bad).toBe(false);
    }
    // the built-in keys, and the names `extra` itself refuses
    for (const reserved of [
      'phone',
      'personalPhone',
      'note',
      'startDate',
      'birthDate',
      'address',
      'mapUrl',
      'addresses',
      'usualPlace',
      'photoPins',
      'constructor',
      'prototype',
      'isDeleted',
    ]) {
      expect(fieldKeyIsValid(reserved), reserved).toBe(false);
    }
    // unique in the list
    const one = { key: 'a', label, kind: 'text' };
    expect(customFieldsSchema.safeParse([one, { ...one, key: 'b' }]).success).toBe(true);
    expect(customFieldsSchema.safeParse([one, one]).success).toBe(false);
    expect(customFieldSchema.safeParse({ ...one, key: 'phone' }).success).toBe(false);
  });

  it('a setup holds no own field whose key the app keeps for itself, the start date’s, the birth date’s and the address’s among them', () => {
    for (const key of [
      'address',
      'mapUrl',
      'addresses',
      'usualPlace',
      'birthDate',
      'startDate',
      'isDeleted',
    ]) {
      expect(customFieldsSchema.safeParse([{ key, label, kind: 'text' }]).success, key).toBe(false);
    }
    expect(customFieldsSchema.safeParse([{ key: 'street', label, kind: 'text' }]).success).toBe(
      true,
    );
  });

  it('The root adds the company’s own fields to a person, each with a name in Vietnamese and English, a kind (text, number, date, or a choice from a list) and whether the list shows it', () => {
    const parsed = customFieldSchema.parse({ key: 'a', label, kind: 'text' });
    // the options and the list default to none and no
    expect(parsed).toEqual({ key: 'a', label, kind: 'text', options: [], inList: false });
    // a name in each language, and a kind from the four
    expect(
      customFieldSchema.safeParse({ key: 'a', label: { vi: 'x' }, kind: 'text' }).success,
    ).toBe(false);
    expect(customFieldSchema.safeParse({ key: 'a', label, kind: 'file' }).success).toBe(false);
    // a choice holds options, each once; no other kind holds any
    const option = { value: 'x', label };
    expect(customFieldSchema.safeParse({ key: 'a', label, kind: 'choice' }).success).toBe(false);
    expect(
      customFieldSchema.safeParse({ key: 'a', label, kind: 'choice', options: [option] }).success,
    ).toBe(true);
    expect(
      customFieldSchema.safeParse({ key: 'a', label, kind: 'choice', options: [option, option] })
        .success,
    ).toBe(false);
    expect(
      customFieldSchema.safeParse({ key: 'a', label, kind: 'text', options: [option] }).success,
    ).toBe(false);
  });

  it('A value is checked as its kind says: text, a number, a real date, or one of the choice’s options; an empty one is fine', () => {
    expect(fieldValueIsValid(field('text'), 'anything', 'vi')).toBe(true);
    expect(fieldValueIsValid(field('text'), 'x'.repeat(500), 'vi')).toBe(true);
    expect(fieldValueIsValid(field('text'), 'x'.repeat(501), 'vi')).toBe(false);
    for (const good of ['3', '-3', '0', '3.5', '3,5', ' 7 ', '3.', '.5', '1.500', '3 4']) {
      expect(fieldValueIsValid(field('number'), good, 'vi'), good).toBe(true);
    }
    for (const bad of ['abc', '-', '1e3', '1,2,3', '3-']) {
      expect(fieldValueIsValid(field('number'), bad, 'vi'), bad).toBe(false);
    }
    expect(fieldValueIsValid(field('date'), '2026-10-29', 'vi')).toBe(true);
    for (const bad of ['29/10/2026', '2026-13-01', '2026-02-30', '2026-1-1', 'today']) {
      expect(fieldValueIsValid(field('date'), bad, 'vi'), bad).toBe(false);
    }
    // the start and birth dates are checked by the same day check
    expect(dayIsValid('2026-10-29')).toBe(true);
    for (const bad of ['', '2026-02-30', '2026-13-01', '29/10/2026', '2026-1-1']) {
      expect(dayIsValid(bad), bad).toBe(false);
    }
    expect(fieldValueIsValid(choice, 'b2', 'vi')).toBe(true);
    expect(fieldValueIsValid(choice, 'd', 'vi')).toBe(false);
    for (const kind of ['text', 'number', 'date', 'choice'] as const) {
      expect(fieldValueIsValid(kind === 'choice' ? choice : field(kind), '  ', 'vi'), kind).toBe(
        true,
      );
    }
  });

  it('keeps a number as a number and the rest as text, nothing for an empty value, and reads a kept value back for the form and the list', () => {
    expect(fieldValueToStore(field('number'), ' 3,5 ', 'vi')).toBe(3.5);
    expect(fieldValueToStore(field('text'), ' hi ', 'vi')).toBe('hi');
    expect(fieldValueToStore(field('date'), '2026-10-29', 'vi')).toBe('2026-10-29');
    expect(fieldValueToStore(field('text'), '  ', 'vi')).toBeUndefined();

    expect(fieldValueToText(3.5, 'en')).toBe('3.5');
    expect(fieldValueToText('x', 'en')).toBe('x');
    expect(fieldValueToText(undefined, 'en')).toBe('');
    expect(fieldValueToText({ nested: true }, 'en')).toBe('');
    // a choice is shown by its name in the language, or as kept when its option is gone
    expect(fieldValueShown(choice, 'b2', 'vi')).toBe('Hạng B2');
    expect(fieldValueShown(choice, 'b2', 'en')).toBe('Class B2');
    expect(fieldValueShown(choice, 'gone', 'en')).toBe('gone');
    expect(fieldValueShown(field('number'), 4, 'en')).toBe('4');
  });
});

describe('a company’s own lists of values', () => {
  const sizes = field('choices', {
    options: ['S', 'M', 'L'].map((value) => ({
      value,
      label: { vi: `Cỡ ${value}`, en: `Size ${value}` },
    })),
  });
  const colours = field('words');

  it('a list of choices holds options as a choice does, a list of words holds none, and the staff is offered four kinds', () => {
    const option = { value: 'S', label };
    const parse = (kind: string, options: unknown[] = []) =>
      customFieldSchema.safeParse({ key: 'a', label, kind, options }).success;
    expect(parse('choices')).toBe(false);
    expect(parse('choices', [option])).toBe(true);
    expect(parse('choices', [option, option])).toBe(false);
    expect(parse('words')).toBe(true);
    expect(parse('words', [option])).toBe(false);
    expect(STAFF_FIELD_KINDS).toEqual(['text', 'number', 'date', 'choice']);
  });

  it('reads words split on commas, trimmed, the empty dropped, each once', () => {
    expect(wordsOf(' S, M ,,L, S ,')).toEqual(['S', 'M', 'L']);
    expect(wordsOf('  ')).toEqual([]);
  });

  it('checks each word of choices against the options and the count and length of words, an empty value being fine', () => {
    expect(fieldValueIsValid(sizes, 'S, L', 'vi')).toBe(true);
    expect(fieldValueIsValid(sizes, 'S, XL', 'vi')).toBe(false);
    expect(fieldValueIsValid(sizes, ' ', 'vi')).toBe(true);
    expect(fieldValueIsValid(colours, 'Trắng, Đen', 'vi')).toBe(true);
    expect(fieldValueIsValid(colours, ' ', 'vi')).toBe(true);
    const many = (n: number) => Array.from({ length: n }, (_, at) => `w${at}`).join(', ');
    expect(fieldValueIsValid(colours, many(WORDS_MAX), 'vi')).toBe(true);
    expect(fieldValueIsValid(colours, many(WORDS_MAX + 1), 'vi')).toBe(false);
    expect(fieldValueIsValid(colours, 'x'.repeat(WORD_LENGTH_MAX), 'vi')).toBe(true);
    expect(fieldValueIsValid(colours, 'x'.repeat(WORD_LENGTH_MAX + 1), 'vi')).toBe(false);
  });

  it('stores the words as an array, nothing when empty, and writes them back joined by ", "', () => {
    expect(fieldValueToStore(sizes, 'S, M, S', 'vi')).toEqual(['S', 'M']);
    expect(fieldValueToStore(colours, ' ', 'vi')).toBeUndefined();
    expect(fieldValueToText(['S', 'M', 4], 'vi')).toBe('S, M');
    expect(fieldValueToText([], 'vi')).toBe('');
  });

  it('shows choices by the options’ names, a removed option as kept, and words as kept', () => {
    expect(fieldValueShown(sizes, ['S', 'XL'], 'vi')).toBe('Cỡ S, XL');
    expect(fieldValueShown(sizes, ['M'], 'en')).toBe('Size M');
    expect(fieldValueShown(colours, ['Trắng', 'Đen'], 'vi')).toBe('Trắng, Đen');
  });
});

describe('the person’s optional fields', () => {
  it('names every switch and sign-in once, and refuses one left out, one it does not know and what is no object', () => {
    expect(staffFieldsSchema.parse(NO_FIELDS)).toEqual(NO_FIELDS);
    const { avatar: _, ...rest } = NO_FIELDS;
    for (const bad of [null, 'photo', 5, {}, rest, { ...rest, photo: true }]) {
      expect(staffFieldsSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('numbering', () => {
  it('A code left empty is the next number under the company’s prefix and length (`NV-` and 3 digits until the root sets them), counted past every code ever given, people who left included', () => {
    expect(DEFAULT_NUMBERING).toEqual({ prefix: 'NV-', digits: 3 });
    expect(nextCode(DEFAULT_NUMBERING, [])).toBe('NV-001');
    // past the highest, not the count, and other codes are not numbers under this prefix
    expect(nextCode(DEFAULT_NUMBERING, ['NV-001', 'NV-007', 'NV-003', 'AB-9', 'NV-X'])).toBe(
      'NV-008',
    );
    expect(nextCode({ prefix: 'NV', digits: 3 }, ['NV009', 'NV010'])).toBe('NV011');
    expect(nextCode({ prefix: '', digits: 2 }, ['09'])).toBe('10');
    // a number past the width grows
    expect(nextCode({ prefix: 'A-', digits: 1 }, ['A-9'])).toBe('A-10');
    // a prefix is a prefix: a longer one does not count
    expect(nextCode({ prefix: 'A-', digits: 2 }, ['A-B-05'])).toBe('A-01');
  });

  it('A number of ten figures or more, a phone or an identity card typed as a code, counts for nothing and never moves the numbering', () => {
    expect(numberIn('NV-042', 'NV-')).toBe(42);
    expect(numberIn('NV-999999998', 'NV-')).toBe(999999998);
    // nine nines, the code of a walk-in customer, counts as none: the largest counted number goes on
    expect(numberIn('NV-999999999', 'NV-')).toBe(0);
    expect(nextCode(DEFAULT_NUMBERING, ['NV-003', 'NV-999999999'])).toBe('NV-004');
    expect(numberIn('NV-0901234567', 'NV-')).toBe(0);
    expect(numberIn('NV-9999999999999999', 'NV-')).toBe(0);
    expect(numberIn('USR-1', 'NV-')).toBe(0);
    expect(nextCode(DEFAULT_NUMBERING, ['NV-003', 'NV-0901234567'])).toBe('NV-004');
    expect(nextCode(DEFAULT_NUMBERING, ['NV-9999999999999999'])).toBe('NV-001');
  });

  it('A prefix is up to 10 letters A to Z, digits and hyphens and the digits 1 to 8, so a code is at least 2 and at most 20 characters', () => {
    expect(numberingSchema.safeParse({ prefix: 'NV-', digits: 4 }).success).toBe(true);
    expect(numberingSchema.safeParse({ prefix: '', digits: 2 }).success).toBe(true);
    for (const bad of [
      { prefix: '', digits: 1 },
      { prefix: 'nv', digits: 4 },
      { prefix: 'A'.repeat(11), digits: 4 },
      { prefix: 'A', digits: 0 },
      { prefix: 'A', digits: 9 },
      { prefix: 'A', digits: 1.5 },
    ]) {
      expect(numberingSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('what a delivery note keeps of its order’s own values', () => {
  const field = (key: string, onNote?: true): CustomField => ({
    key,
    label: { vi: key, en: key },
    kind: 'text',
    options: [],
    inList: false,
    ...(onNote ? { onNote } : {}),
  });
  const fields = [field('channel', true), field('memo'), field('toString', true)];

  it('is the ticked fields the order holds, and none where there is none', () => {
    expect(noteFieldsOf({ channel: 'Zalo', memo: 'x' }, fields)).toEqual({ channel: 'Zalo' });
    expect(noteFieldsOf({ memo: 'x' }, fields)).toBeUndefined();
    expect(noteFieldsOf({ channel: 'Zalo' }, [])).toBeUndefined();
  });
});
