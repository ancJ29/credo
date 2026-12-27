import { screen } from '@testing-library/react';
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../tests/render';
import {
  marksOf,
  numberOf,
  plainNumberOf,
  priceOf,
  quantityOf,
  steppedCell,
  steppedQuantity,
  useMoney,
} from './number';

/** What the data set holds: its prices (whole dong, in the thousands and millions), quantities and totals. */
const VALUES = [0, 1, 7, 12, 999, 1000, 12500, 85000, 123456, 1250000, 18400500, 0.5, 1000.5];

/** The text the screens wrote before, by hand, in each language. */
const BY_HAND = (value: number, language: string) => new Intl.NumberFormat(language).format(value);

describe('a number, a price and a number’s marks', () => {
  it('a number reads as the screens wrote it, in both languages, for each value of the data set', () => {
    for (const language of ['vi', 'en'] as const)
      for (const value of VALUES) expect(numberOf(value, language)).toBe(BY_HAND(value, language));
  });

  it('a quantity box’s number has the decimal mark and no thousands mark', () => {
    expect(plainNumberOf(1250.5, 'vi')).toBe('1250,5');
    expect(plainNumberOf(1250.5, 'en')).toBe('1250.5');
    expect(plainNumberOf(10000, 'vi')).toBe('10000');
  });

  it('makes one formatter a language, never one for each number', () => {
    const made = vi.spyOn(Intl, 'NumberFormat');
    for (const value of VALUES) {
      numberOf(value, 'fr');
      plainNumberOf(value, 'fr');
      marksOf('fr');
    }
    // the grouped one, the plain one and the one `numberMarks` of `@credo/shared` keeps
    expect(made).toHaveBeenCalledTimes(3);
    made.mockRestore();
  });

  it('a price reads as a number does, and a thousand is 1.000 in Vietnamese and 1,000 in English', () => {
    for (const language of ['vi', 'en'] as const)
      for (const value of VALUES) expect(priceOf(value, language)).toBe(numberOf(value, language));
    expect(priceOf(1250000, 'vi')).toBe('1.250.000');
    expect(priceOf(1250000, 'en')).toBe('1,250,000');
  });

  it('the marks are the thousands mark and the decimal mark of the language', () => {
    expect(marksOf('vi')).toEqual({ group: '.', decimal: ',' });
    expect(marksOf('en')).toEqual({ group: ',', decimal: '.' });
  });
});

describe('an amount in dong', () => {
  const Amount = () => createElement('p', null, useMoney()(1250000));

  it('reads as the language writes it, with its unit', () => {
    draw(createElement(Amount), 'vi');
    expect(screen.getByText('1.250.000 đ')).toBeDefined();
  });

  it('reads in English with VND', () => {
    draw(createElement(Amount), 'en');
    expect(screen.getByText('1,250,000 VND')).toBeDefined();
  });
});

describe('a quantity as it is typed', () => {
  const NONE = null;
  /** [typed, Vietnamese reads, English reads]; null is no quantity. */
  const CASES: [string, number | null, number | null][] = [
    ['5', 5, 5],
    ['05', 5, 5],
    ['2,5', 2.5, 2.5],
    ['2.5', 2.5, 2.5],
    ['2,', 2, 2],
    ['2.', 2, 2],
    [',5', 0.5, 0.5],
    ['.5', 0.5, 0.5],
    ['0,5', 0.5, 0.5],
    ['0.500', 0.5, 0.5],
    ['0,001', 0.001, 0.001],
    ['1,25', 1.25, 1.25],
    ['1.250', 1250, 1.25],
    ['1,250', 1.25, 1250],
    ['1.250,5', 1250.5, NONE],
    ['1,250.5', NONE, 1250.5],
    ['12.345', 12345, 12.345],
    ['2.555', 2555, 2.555],
    ['1.250.000', NONE, NONE],
    ['100.000', 100000, 100],
    ['100,000', 100, 100000],
    ['100.001', NONE, 100.001],
    [' 2 500 ', 2500, 2500],
    ['2\u00a05', 25, 25],
    ['1 250', 1250, 1250],
    ['0', NONE, NONE],
    ['0,0', NONE, NONE],
    ['0,0004', NONE, NONE],
    ['1,2345', NONE, NONE],
    ['2.5555', NONE, NONE],
    ['1.2.3', NONE, NONE],
    ['2,5,5', NONE, NONE],
    ['2,5.5', NONE, NONE],
    ['-2', NONE, NONE],
    ['abc', NONE, NONE],
    ['2a', NONE, NONE],
    [',', NONE, NONE],
    ['.', NONE, NONE],
    ['1,.5', NONE, NONE],
    ['99999999999', NONE, NONE],
  ];
  const read = (text: string, language: string) => {
    const typed = quantityOf(text, language);
    return typed.kind === 'quantity' ? typed.value : null;
  };

  it('is read by the language’s own mark, the other mark being thousands or a decimal one', () => {
    for (const [text, vi, en] of CASES) {
      expect([text, 'vi', read(text, 'vi')]).toEqual([text, 'vi', vi]);
      expect([text, 'en', read(text, 'en')]).toEqual([text, 'en', en]);
    }
  });

  it('is none when nothing but spaces is typed, and is written as numberOf writes it', () => {
    for (const text of ['', ' ', '\u00a0'])
      expect(quantityOf(text, 'vi')).toEqual({ kind: 'none' });
    expect(quantityOf('abc', 'vi')).toEqual({ kind: 'bad' });
    expect(numberOf(2.5, 'vi')).toBe('2,5');
    expect(numberOf(1250, 'vi')).toBe('1.250');
    expect(numberOf(0.001, 'en')).toBe('0.001');
  });
});

describe('a quantity one press away', () => {
  const step = (text: string, by: 1 | -1) => steppedQuantity(quantityOf(text, 'vi'), by);

  it('steps by one, in thousandths, an empty box counting as 1', () => {
    expect(step('', 1)).toBe(2);
    expect(step('2,5', 1)).toBe(3.5);
    expect(step('2,5', -1)).toBe(1.5);
    expect(step('12345,125', 1)).toBe(12346.125);
    expect(step('2', -1)).toBe(1);
  });

  it('gives none under 1, above the most, and over a text that is no quantity', () => {
    for (const text of ['', '1', '1,5', '0,5']) expect(step(text, -1)).toBeNull();
    expect(step('0,5', 1)).toBe(1.5);
    expect(step('100000', 1)).toBeNull();
    expect(step('99999', 1)).toBe(100_000);
    expect(step('abc', 1)).toBeNull();
    expect(step('abc', -1)).toBeNull();
  });
});

describe('a box of the grid one press away', () => {
  const step = (text: string, by: 1 | -1) => steppedCell(quantityOf(text, 'vi'), by);

  it('counts an empty box as 0, and empties one by one less from 1 or under', () => {
    expect(step('', 1)).toBe(1);
    expect(step('2,5', 1)).toBe(3.5);
    expect(step('2,5', -1)).toBe(1.5);
    expect(step('1', -1)).toBe('');
    expect(step('0,5', -1)).toBe('');
  });

  it('gives none for one less of nothing, above the most, and over a wrong text', () => {
    expect(step('', -1)).toBeNull();
    expect(step('100000', 1)).toBeNull();
    expect(step('abc', 1)).toBeNull();
    expect(step('abc', -1)).toBeNull();
  });
});
