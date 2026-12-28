import { customFieldSchema } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { type OwnDraft, ownDraftsOf, ownFieldsFrom } from './OwnFieldsEditor';
import { optionValueFor } from '../optionValue';

const saved = customFieldSchema.parse({
  key: 'group',
  label: { vi: 'Nhóm', en: 'Group' },
  kind: 'choice',
  options: [
    { value: 'retail', label: { vi: 'Khách lẻ', en: 'Retail' } },
    { value: 'KH_2', label: { vi: 'Đại lý', en: 'Agent' } },
  ],
});

const option = (key: number, vi: string, value = '') => ({ key, value, vi, en: `${vi} en` });
const draftWith = (options: OwnDraft['options'], gone: string[] = []): OwnDraft => ({
  ...ownDraftsOf([saved])[0],
  options,
  gone,
});
const valuesOf = (own: OwnDraft[]) => {
  const result = ownFieldsFrom(own);
  return result.success ? result.data[0].options.map((one) => one.value) : null;
};

describe('optionValueFor', () => {
  it('makes a value from the Vietnamese name: accents off, lower case, one "-" between words', () => {
    expect(optionValueFor('Khách lẻ', new Set())).toBe('khach-le');
    expect(optionValueFor('  Đại   lý (cấp 1)! ', new Set())).toBe('dai-ly-cap-1');
    expect(optionValueFor('Đ', new Set())).toBe('d');
  });

  it('is different from every value taken, whatever its case', () => {
    expect(optionValueFor('Khách lẻ', new Set(['khach-le']))).toBe('khach-le-2');
    expect(optionValueFor('Khách lẻ', new Set(['KHACH-LE', 'khach-le-2']))).toBe('khach-le-3');
  });

  it('still gives a value where no letter or digit is left, and keeps within the schema’s 64', () => {
    expect(optionValueFor('???', new Set())).toBe('option');
    expect(optionValueFor('', new Set(['option']))).toBe('option-2');
    const long = optionValueFor('a'.repeat(100), new Set(['a'.repeat(60)]));
    expect(long).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
    expect(optionValueFor('a'.repeat(59) + '-' + 'b'.repeat(40), new Set())).toMatch(
      /^[a-z0-9-]{1,64}$/,
    );
    const tight = optionValueFor('a'.repeat(100), new Set(['a'.repeat(60)]));
    expect(tight).not.toBe('a'.repeat(60));
  });
});

describe('ownFieldsFrom, the options of a choice', () => {
  it('keeps the value a saved option holds, whatever its names become', () => {
    const renamed = draftWith([option(1, 'Bán lẻ', 'retail'), option(2, 'Đại lý cấp 1', 'KH_2')]);
    expect(valuesOf([renamed])).toEqual(['retail', 'KH_2']);
  });

  it('makes a new option’s value once from its Vietnamese name, and never again once saved', () => {
    const first = draftWith([...ownDraftsOf([saved])[0].options, option(9, 'Khách quen')]);
    expect(valuesOf([first])).toEqual(['retail', 'KH_2', 'khach-quen']);
    // saved and read back: the value is held, and a later rename leaves it
    const result = ownFieldsFrom([first]);
    const back = ownDraftsOf(result.success ? result.data : []);
    back[0].options[2].vi = 'Khách thân thiết';
    expect(valuesOf(back)).toEqual(['retail', 'KH_2', 'khach-quen']);
  });

  it('is different from every other value of the field, and from the ones removed in the same edit', () => {
    const own = draftWith(
      [option(1, 'Khách lẻ', 'retail'), option(8, 'Retail'), option(9, 'Retail ')],
      ['retail-2'],
    );
    // the two "Retail" are one name: refused; with one, its value skips `retail` and the removed `retail-2`
    expect(valuesOf([own])).toBeNull();
    const one = draftWith([option(1, 'Khách lẻ', 'retail'), option(8, 'Retail')], ['retail-2']);
    expect(valuesOf([one])).toEqual(['retail', 'retail-3']);
  });

  it('gives a name that leaves no letter or digit a value', () => {
    const own = draftWith([option(1, 'Khách lẻ', 'retail'), option(8, '***'), option(9, '+++')]);
    expect(valuesOf([own])).toEqual(['retail', 'option', 'option-2']);
  });

  it('refuses two options of one name when one is new, as a wrong name is, and not two saved ones as they are', () => {
    expect(
      valuesOf([draftWith([option(1, 'Khách lẻ', 'retail'), option(2, 'khách lẻ')])]),
    ).toBeNull();
    expect(
      valuesOf([draftWith([option(1, 'Khách lẻ', 'retail'), option(2, 'khách lẻ', 'KH_2')])]),
    ).toEqual(['retail', 'KH_2']);
  });

  it('leaves a value an existing file spells in another form as it is, and makes none for a field that is no choice', () => {
    const odd = draftWith([option(1, 'Khách lẻ', ' Retail_9-x ')]);
    expect(valuesOf([odd])).toEqual(['Retail_9-x']);
    const text: OwnDraft = { ...draftWith([option(1, 'x')]), kind: 'text' };
    expect(ownFieldsFrom([text]).success).toBe(true);
  });
});

describe('ownFieldsFrom, the tick "picked on orders"', () => {
  const many = customFieldSchema.parse({
    key: 'size',
    label: { vi: 'Size', en: 'Size' },
    kind: 'words',
    pickedOnOrder: true,
  });
  const savedAs = (draft: OwnDraft) => {
    const result = ownFieldsFrom([draft]);
    return result.success ? result.data[0] : null;
  };

  it('is read back and saved where ticked, and no key where it is not or the kind holds one value', () => {
    const [draft] = ownDraftsOf([many]);
    expect(savedAs(draft)).toEqual(many);
    expect(savedAs({ ...draft, pickedOnOrder: false })).not.toHaveProperty('pickedOnOrder');
    expect(savedAs({ ...draft, kind: 'text' })).not.toHaveProperty('pickedOnOrder');
    expect(savedAs(ownDraftsOf([saved])[0])).not.toHaveProperty('pickedOnOrder');
  });
});
