import { describe, expect, it } from 'vitest';
import { markLetter } from './markLetter';

describe('the letters of the drawn mark', () => {
  it('are the first of the name in capitals where the company has none, or letters the app cannot draw', () => {
    expect(markLetter('  quần áo')).toBe('Q');
    expect(markLetter('')).toBe('');
    expect(markLetter('Quần áo', undefined)).toBe('Q');
    expect(markLetter('Quần áo', 'T@')).toBe('Q');
  });

  it('are the company’s own where drawable', () => {
    expect(markLetter('Quần áo', 'TH')).toBe('TH');
    expect(markLetter('Quần áo', 'Đ')).toBe('Đ');
  });
});
