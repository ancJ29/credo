import { describe, expect, it } from 'vitest';
import { BREAK_QUERIES, BREAKS, below, EM, from, WIDTHS } from './widths';

describe('the screen widths', () => {
  it('are the three the app is drawn and walked at, widest first', () => {
    // pinned as literals on purpose: a test that read the constant would follow it to any value
    expect(WIDTHS).toEqual({ pc: 1280, tablet: 768, phone: 390 });
    expect(Object.keys(WIDTHS)).toEqual(['pc', 'tablet', 'phone']);
  });
});

describe('the breaks', () => {
  it('are written in ems of 16 px, pinned as a literal', () => {
    expect(EM).toBe(16);
  });

  it('are the widths where the layout changes, pinned as literals', () => {
    expect(BREAKS).toEqual({ tablet: 768, medium: 992, wide: 1200, pc: 1280 });
    expect(BREAKS.tablet).toBe(WIDTHS.tablet);
    expect(BREAKS.pc).toBe(WIDTHS.pc);
  });

  it('build a query a break in em, and its pair one hundredth of an em short', () => {
    expect(from('tablet')).toBe('(min-width: 48em)');
    expect(from('medium')).toBe('(min-width: 62em)');
    expect(below('wide')).toBe('(max-width: 74.99em)');
    expect(below('pc')).toBe('(max-width: 79.99em)');
  });

  it('name the queries the stylesheets write, each one the app has always used', () => {
    expect(BREAK_QUERIES).toEqual({
      phone: '(max-width: 47.99em)',
      tablet: '(min-width: 48em) and (max-width: 74.99em)',
      'from-tablet': '(min-width: 48em)',
      'from-medium': '(min-width: 62em)',
      wide: '(min-width: 75em)',
      'not-wide': '(max-width: 74.99em)',
      'from-pc': '(min-width: 80em)',
      'tablet-to-pc': '(min-width: 48em) and (max-width: 79.99em)',
    });
  });
});
