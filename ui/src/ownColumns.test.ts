import type { CustomField } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from './i18n';
import { ownRead, ownSample, ownSlot, ownWrite, plain } from './ownColumns';

const field = (kind: CustomField['kind']): CustomField => ({
  key: 'k',
  label: { vi: 'Trường', en: 'Field' },
  kind,
  options:
    kind === 'choice' || kind === 'choices'
      ? [
          { value: 'a', label: { vi: 'Đại lý', en: 'Dealer' } },
          { value: 'b', label: { vi: 'Khách lẻ', en: 'Retail' } },
        ]
      : [],
  inList: false,
});

describe('the columns of a company’s own fields', () => {
  it('are told apart from a built-in column of the same key, and compared as a person types them', () => {
    expect(ownSlot('name')).toBe('own:name');
    expect(plain('  Đại  Lý *')).toBe('dai ly');
  });

  it('give each kind a sample and a note in the language', () => {
    expect(ownSample(field('choice'), 1, 'en')).toBe('Retail');
    expect(ownSample(field('choice'), 5, 'en')).toBe('Dealer');
    expect(ownSample(field('text'), 0, 'vi')).toBe(DICTIONARIES.vi.import.sampleText);
    expect(ownSample(field('number'), 1, 'en')).toBe('2');
    expect(ownSample(field('date'), 0, 'en')).toBe('2026-01-15');
    expect(ownWrite(field('choice'), 'vi')).toContain('Đại lý, Khách lẻ');
    expect(ownWrite(field('date'), 'en')).toBe(DICTIONARIES.en.import.writeDate);
  });

  it('read a cell by its kind: a choice by its key or name, a number as a number, nothing for an empty cell, null where it does not fit', () => {
    expect(ownRead(field('choice'), 'dai ly')).toEqual({ value: 'a' });
    expect(ownRead(field('choice'), 'Retail')).toEqual({ value: 'b' });
    expect(ownRead(field('choice'), 'b')).toEqual({ value: 'b' });
    expect(ownRead(field('choice'), 'nope')).toBeNull();
    expect(ownRead(field('number'), '1,5')).toEqual({ value: 1.5 });
    expect(ownRead(field('number'), 'x')).toBeNull();
    expect(ownRead(field('text'), '')).toEqual({ value: undefined });
  });

  it('read a number cell as the form reads a number, by the language shown, and a cell Excel holds as a number as that number', () => {
    expect(ownRead(field('number'), '1.500', 'vi')).toEqual({ value: 1500 });
    expect(ownRead(field('number'), '1,5', 'vi')).toEqual({ value: 1.5 });
    expect(ownRead(field('number'), '1,500', 'en')).toEqual({ value: 1500 });
    expect(ownRead(field('number'), '1.500', 'en')).toEqual({ value: 1.5 });
    expect(ownRead(field('number'), '-3', 'vi')).toEqual({ value: -3 });
    expect(ownRead(field('number'), '0', 'vi')).toEqual({ value: 0 });
    // Excel gave a number: it is that number, in either language, never read through its text ("1500.5" would read as 1.5005)
    for (const language of ['vi', 'en']) {
      expect(ownRead(field('number'), 1500.5, language)).toEqual({ value: 1500.5 });
      expect(ownRead(field('number'), 2015, language)).toEqual({ value: 2015 });
    }
    expect(ownRead(field('number'), Number.POSITIVE_INFINITY, 'vi')).toBeNull();
  });

  it('read a date typed as the form takes it (29/10/2026, 5/9/2026) as that day, and 2026-10-29 as before; a day that is none stays refused', () => {
    expect(ownRead(field('date'), '29/10/2026')).toEqual({ value: '2026-10-29' });
    expect(ownRead(field('date'), '5/9/2026')).toEqual({ value: '2026-09-05' });
    expect(ownRead(field('date'), '2026-10-29')).toEqual({ value: '2026-10-29' });
    expect(ownRead(field('date'), new Date('2026-10-29T00:00:00Z'))).toEqual({
      value: '2026-10-29',
    });
    expect(ownRead(field('date'), '30/02/2026')).toBeNull();
    expect(ownRead(field('date'), 'today')).toBeNull();
  });

  it('give a list of choices and a list of words their sample and note, and read a cell of words by option or name', () => {
    expect(ownSample(field('choices'), 0, 'en')).toBe('Dealer, Retail');
    expect(ownSample(field('words'), 0, 'vi')).toBe(DICTIONARIES.vi.import.sampleWords);
    expect(ownWrite(field('choices'), 'vi')).toContain('Đại lý, Khách lẻ');
    expect(ownWrite(field('words'), 'en')).toBe(DICTIONARIES.en.import.writeWords);
    expect(ownRead(field('choices'), 'Đại lý, retail, a')).toEqual({ value: ['a', 'b'] });
    expect(ownRead(field('choices'), 'Đại lý, nope')).toBeNull();
    expect(ownRead(field('choices'), '')).toEqual({ value: undefined });
    expect(ownRead(field('words'), 'S, M , L, S')).toEqual({ value: ['S', 'M', 'L'] });
  });
});
