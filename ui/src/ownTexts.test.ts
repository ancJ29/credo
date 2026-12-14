import type { CustomField } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { ownStored, ownTextsOf, refusedFields } from './ownTexts';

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
