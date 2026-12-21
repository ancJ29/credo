import type { CustomField } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { ownValueShown } from './ownValue';

const field = (kind: CustomField['kind']): CustomField => ({
  key: 'k',
  kind,
  label: { vi: 'Trường', en: 'Field' },
  options: [{ value: 'a', label: { vi: 'Hợp đồng', en: 'Contract' } }],
  inList: true,
});

describe('ownValueShown', () => {
  it('writes a date as the language writes it, and what is not a day as it stands', () => {
    expect(ownValueShown(field('date'), '2024-03-04', 'vi')).toBe('04/03/2024');
    expect(ownValueShown(field('date'), '2024-03-04', 'en')).toBe('4 Mar 2024');
    expect(ownValueShown(field('date'), 'soon', 'vi')).toBe('soon');
  });

  it('shows a choice by its name in the language, a number or text as kept, and nothing as empty', () => {
    expect(ownValueShown(field('choice'), 'a', 'vi')).toBe('Hợp đồng');
    expect(ownValueShown(field('choice'), 'a', 'en')).toBe('Contract');
    expect(ownValueShown(field('number'), 12, 'vi')).toBe('12');
    expect(ownValueShown(field('text'), undefined, 'vi')).toBe('');
  });

  it('shows a list of choices by the names of its options joined by ", ", and words as kept', () => {
    expect(ownValueShown(field('choices'), ['a', 'gone'], 'en')).toBe('Contract, gone');
    expect(ownValueShown(field('words'), ['Trắng', 'Đen'], 'vi')).toBe('Trắng, Đen');
  });
});
