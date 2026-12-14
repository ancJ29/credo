import { describe, expect, it } from 'vitest';
import type { CustomField } from './fields';
import { fieldValueIsValid, fieldValueShown, fieldValueToStore, fieldValueToText } from './fields';
import { numberMarks, readNumberText, writeNumberText } from './numberText';

const RULE = { minus: true, decimals: Infinity } as const;
const number: CustomField = {
  key: 'kg',
  label: { vi: 'Khối lượng', en: 'Weight' },
  kind: 'number',
  options: [],
  inList: false,
};
const read = (text: string, language: string) => readNumberText(text, language, RULE);

describe('a number as a person types it', () => {
  it('reads "1.500" as 1500 and "1,5" and "1.5" as 1.5 in Vietnamese; "1,500" as 1500 and "1.500" as 1.5 in English', () => {
    expect(read('1.500', 'vi')).toEqual({ kind: 'number', value: 1500 });
    expect(read('1,5', 'vi')).toEqual({ kind: 'number', value: 1.5 });
    expect(read('1.5', 'vi')).toEqual({ kind: 'number', value: 1.5 });
    expect(read('1,500', 'en')).toEqual({ kind: 'number', value: 1500 });
    expect(read('1.500', 'en')).toEqual({ kind: 'number', value: 1.5 });
    expect(read('1.234.567,5', 'vi')).toEqual({ kind: 'number', value: 1234567.5 });
  });

  it('allows a minus and zero, and refuses what is no number', () => {
    expect(read('-3', 'vi')).toEqual({ kind: 'number', value: -3 });
    expect(read('0', 'vi')).toEqual({ kind: 'number', value: 0 });
    expect(read('-0', 'vi')).toEqual({ kind: 'number', value: 0 });
    expect(read('', 'vi')).toEqual({ kind: 'none' });
    expect(read('-', 'vi')).toEqual({ kind: 'bad' });
    for (const bad of ['abc', '.', ',', '1.2.3', '1,2,3', '1.2,3.4', '1e3', '--3'])
      expect(read(bad, 'vi'), bad).toEqual({ kind: 'bad' });
    expect(readNumberText('-3', 'vi', { minus: false, decimals: 3 })).toEqual({ kind: 'bad' });
    expect(readNumberText('1,2345', 'vi', { minus: false, decimals: 3 })).toEqual({ kind: 'bad' });
    expect(read('9'.repeat(400), 'vi')).toEqual({ kind: 'bad' });
  });

  it('writes a number back so that the box read again is the same number, in both languages: no thousands mark, the language’s decimal mark', () => {
    expect(numberMarks('vi')).toEqual({ group: '.', decimal: ',' });
    for (const language of ['vi', 'en'])
      for (const value of [0, -3, 1.5, 1.125, 1500, 2015, 1234.5]) {
        const text = writeNumberText(value, language);
        expect(text.includes(numberMarks(language).group), text).toBe(false);
        expect(read(text, language), `${language} ${text}`).toEqual({ kind: 'number', value });
      }
    expect(writeNumberText(1.5, 'vi')).toBe('1,5');
    expect(writeNumberText(1.125, 'vi')).toBe('1,125');
    expect(writeNumberText(2015, 'vi')).toBe('2015');
  });

  it('a company’s own number is checked, stored, written for the box and shown by the one rule', () => {
    expect(fieldValueIsValid(number, '1.500', 'vi')).toBe(true);
    expect(fieldValueToStore(number, '1.500', 'vi')).toBe(1500);
    expect(fieldValueToStore(number, '1.500', 'en')).toBe(1.5);
    expect(fieldValueToStore(number, 'abc', 'vi')).toBeUndefined();
    expect(fieldValueToText(1.5, 'vi')).toBe('1,5');
    expect(fieldValueShown(number, 1.125, 'vi')).toBe('1,125');
    expect(fieldValueShown(number, 1.125, 'en')).toBe('1.125');
  });
});
