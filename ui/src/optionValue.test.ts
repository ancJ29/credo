import { describe, expect, it } from 'vitest';
import { optionValueFor } from './optionValue';

describe('the value a new option is stored under', () => {
  const none = new Set<string>();

  it('is made of the name’s letters, a word where nothing is left, and never one that is taken', () => {
    expect(optionValueFor('Khách lẻ', none)).toBe('khach-le');
    expect(optionValueFor('Đỏ', none)).toBe('do');
    expect(optionValueFor('***', none)).toBe('option');
    expect(optionValueFor('Khách lẻ', new Set(['KHACH-LE', 'khach-le-2']))).toBe('khach-le-3');
  });

  it('starts with a letter where it must, as a status’s does, and keeps a number elsewhere', () => {
    expect(optionValueFor('2 lần', none)).toBe('2-lan');
    expect(optionValueFor('2 lần', none, { word: 'step', letterFirst: true })).toBe('step-2-lan');
    expect(optionValueFor('Lần 2', none, { word: 'step', letterFirst: true })).toBe('lan-2');
  });
});
