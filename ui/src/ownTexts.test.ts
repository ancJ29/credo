import type { CustomField } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { INVALID, ownStored, ownTextsOf, refusedFields } from './ownTexts';

const weight: CustomField = {
  key: 'kg',
  label: { vi: 'Khối lượng', en: 'Weight' },
  kind: 'number',
  options: [],
  inList: false,
};

describe('a company’s own number in a form’s box', () => {
  it('a stored number, written in the box and read again, is the same number, in both languages', () => {
    for (const language of ['vi', 'en'])
      for (const value of [0, -3, 1.5, 1.125, 1500, 2015, 1234.5]) {
        const texts = ownTextsOf(language, [weight], { kg: value });
        expect(refusedFields(language, [weight], texts), `${language} ${texts.kg}`).toEqual([]);
        expect(ownStored(language, [weight], texts), `${language} ${texts.kg}`).toEqual({
          kg: value,
        });
      }
  });

  it('the box shows 1.5 as "1,5" in Vietnamese and "1.5" in English, 1.125 as "1,125", and never a thousands mark', () => {
    expect(ownTextsOf('vi', [weight], { kg: 1.5 }).kg).toBe('1,5');
    expect(ownTextsOf('en', [weight], { kg: 1.5 }).kg).toBe('1.5');
    expect(ownTextsOf('vi', [weight], { kg: 1.125 }).kg).toBe('1,125');
    expect(ownTextsOf('vi', [weight], { kg: 2015 }).kg).toBe('2015');
  });

  it('a number typed the Vietnamese way is stored as it reads: "1.500" is 1500, "1,5" is 1.5', () => {
    expect(ownStored('vi', [weight], { kg: '1.500' })).toEqual({ kg: 1500 });
    expect(ownStored('vi', [weight], { kg: '1,5' })).toEqual({ kg: 1.5 });
    expect(ownStored('en', [weight], { kg: '1,500' })).toEqual({ kg: 1500 });
    expect(refusedFields('vi', [weight], { kg: 'abc' })).toEqual(['kg']);
  });
});

describe('a company’s own lists in a form’s box', () => {
  const sizes: CustomField = {
    key: 'size',
    label: { vi: 'Size', en: 'Size' },
    kind: 'choices',
    options: ['S', 'M'].map((value) => ({ value, label: { vi: value, en: value } })),
    inList: true,
  };
  const colours: CustomField = { ...sizes, key: 'colour', kind: 'words', options: [] };

  it('a stored array is written joined by ", ", read again as the same array, and an emptied box removes it', () => {
    const texts = ownTextsOf('vi', [sizes, colours], { size: ['S', 'M'], colour: ['Đen', 'Xám'] });
    expect(texts).toEqual({ size: 'S, M', colour: 'Đen, Xám' });
    expect(ownStored('vi', [sizes, colours], texts)).toEqual({
      size: ['S', 'M'],
      colour: ['Đen', 'Xám'],
    });
    expect(ownStored('vi', [sizes, colours], { size: '', colour: ' ' })).toEqual({
      size: undefined,
      colour: undefined,
    });
  });

  it('refuses an option that is none, but not a removed one the person already holds', () => {
    expect(refusedFields('vi', [sizes, colours], { size: 'S, XL', colour: 'Đen' })).toEqual([
      'size',
    ]);
    expect(refusedFields('vi', [sizes], { size: 'S, XL' }, { size: 'S, XL' })).toEqual([]);
    expect(INVALID.choices).toBe('fields.invalidChoices');
    expect(INVALID.words).toBe('fields.invalidWords');
  });
});
