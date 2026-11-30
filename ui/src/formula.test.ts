import type { CustomField } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { formulaHolds, parseFormula } from './formula';

const date: CustomField = {
  key: 'd',
  label: { vi: 'Ngày', en: 'Day' },
  kind: 'date',
  options: [],
  inList: true,
};
const number: CustomField = { ...date, key: 'n', kind: 'number' };

const holds = (formula: string, field: CustomField, stored: unknown) => {
  const read = parseFormula(formula, field);
  if (!read.ok || !read.formula) throw new Error(`not a formula: ${formula}`);
  return formulaHolds(read.formula, field, stored);
};
const bad = (formula: string, field = date) =>
  expect(parseFormula(formula, field)).toEqual({ ok: false });

describe('the formula of a column', () => {
  it('Every sign, with or without a space, an operand alone meaning equal, and the unicode signs', () => {
    const day = '2025-06-15';
    expect(holds('=15/06/2025', date, day)).toBe(true);
    expect(holds('15/06/2025', date, day)).toBe(true);
    expect(holds('15/06/2025', date, '2025-06-16')).toBe(false);
    expect(holds('<> 15/06/2025', date, day)).toBe(false);
    expect(holds('≠15/06/2025', date, day)).toBe(false);
    expect(holds('> 14/06/2025', date, day)).toBe(true);
    expect(holds('>15/06/2025', date, day)).toBe(false);
    expect(holds('< 16/06/2025', date, day)).toBe(true);
    expect(holds('>=15/06/2025', date, day)).toBe(true);
    expect(holds('≥ 15/06/2025', date, day)).toBe(true);
    expect(holds('<=14/06/2025', date, day)).toBe(false);
    expect(holds('≤14/06/2025', date, day)).toBe(false);
  });

  it('Each date form: dd/mm/yyyy, d/m/yyyy, 4 Nov 2026 and 2026-11-04', () => {
    for (const text of ['04/11/2026', '4/11/2026', '4 Nov 2026', '04 nov 2026', '2026-11-04']) {
      expect(holds(`=${text}`, date, '2026-11-04')).toBe(true);
    }
  });

  it('Two conditions join by và/and (both) or hoặc/or (either), in any case, with a space each side', () => {
    const range = '>=01/01/2025 và <01/01/2026';
    expect(holds(range, date, '2025-05-05')).toBe(true);
    expect(holds(range, date, '2026-05-05')).toBe(false);
    expect(holds('>=01/01/2025 AND <01/01/2026', date, '2025-05-05')).toBe(true);
    expect(holds('<01/01/2025 hoặc >=01/01/2026', date, '2025-05-05')).toBe(false);
    expect(holds('<01/01/2025 Or >=01/01/2026', date, '2027-05-05')).toBe(true);
    expect(holds('<01/01/2025 HOẶC >=01/01/2026', date, '2024-05-05')).toBe(true);
  });

  it('Numbers are written as a number field takes them', () => {
    expect(holds('> 0', number, 5)).toBe(true);
    expect(holds('<0', number, 5)).toBe(false);
    expect(holds('>0 hoặc <0', number, -2)).toBe(true);
    expect(holds('>=1,5', number, 1.5)).toBe(true);
    expect(holds('=3', number, '3')).toBe(true);
  });

  it('Empty cells as in Excel: a comparison never holds, <> with an operand does, = alone finds the empty and <> alone the filled; an unreal kept day is empty', () => {
    for (const sign of ['=', '>', '<', '>=', '<='])
      expect(holds(`${sign}01/01/2025`, date, undefined)).toBe(false);
    expect(holds('<>01/01/2025', date, undefined)).toBe(true);
    expect(holds('=', date, undefined)).toBe(true);
    expect(holds('<>', date, undefined)).toBe(false);
    expect(holds('=', date, '2025-06-15')).toBe(false);
    expect(holds('<>', date, '2025-06-15')).toBe(true);
    expect(holds('=', date, '2025-02-31')).toBe(true);
    expect(holds('>0', number, undefined)).toBe(false);
    expect(holds('=', number, undefined)).toBe(true);
  });

  it('An empty box sets nothing, and each bad formula is not understood', () => {
    expect(parseFormula('  ', date)).toEqual({ ok: true, formula: null });
    bad('>1/1/2025 và <1/1/2026 và >1/1/2020');
    bad('?01/01/2025');
    bad('>01/01/2025 hay <01/01/2026');
    bad('31/02/2025');
    bad('>5');
    bad('> 01/01/2025 và');
    bad('và > 01/01/2025');
    bad('>', date);
    bad('>01/01/2025và<01/01/2026');
    bad('>abc', number);
    bad('=4 Foo 2026');
    bad('>01/01/2025 và >abc');
    bad('>abc và >01/01/2025');
    bad('>01/01/2025', number);
  });
});
