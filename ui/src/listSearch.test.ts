import { describe, expect, it } from 'vitest';
import { encodeState } from './addressState';
import {
  holdsTyped,
  namedFirst,
  searchCriteriaOf,
  searchParamsOf,
  searchSetup,
  searchStateOf,
  typedOptions,
} from './listSearch';

const at = (state: object) => new URLSearchParams({ f: encodeState(state) });

describe('a list’s search, page and size in the address', () => {
  it('are read from and written to the address’s one f, with the staff list’s keys; a plain list has no f, and an f that is not a state reads as nothing set', () => {
    expect(searchCriteriaOf(at({ q: 'lan', g: 3, z: 50 }))).toEqual({
      q: 'lan',
      page: 3,
      size: 50,
      sort: null,
    });
    expect(searchCriteriaOf(new URLSearchParams())).toEqual({
      q: '',
      page: 1,
      size: 20,
      sort: null,
    });
    expect(searchCriteriaOf(new URLSearchParams({ f: '!!' }))).toEqual({
      q: '',
      page: 1,
      size: 20,
      sort: null,
    });
    expect(searchCriteriaOf(at({ q: 5, g: 'x', z: 7 }))).toEqual({
      q: '',
      page: 1,
      size: 20,
      sort: null,
    });

    const written = searchParamsOf({ q: 'hùng', page: 2, size: 100, sort: null });
    expect(searchCriteriaOf(written)).toEqual({ q: 'hùng', page: 2, size: 100, sort: null });
    expect([...written.keys()]).toEqual(['f']);
    expect(searchParamsOf({ q: '', page: 1, size: 20, sort: null }).toString()).toBe('');
    expect(searchStateOf(searchParamsOf({ q: 'a', page: 1, size: 50, sort: null }))).toEqual({
      q: 'a',
      z: 50,
    });
    expect(searchStateOf(new URLSearchParams())).toEqual({});
  });

  it('holds the name’s sort as o: name is A to Z, -name Z to A, anything else none', () => {
    expect(searchCriteriaOf(at({ o: 'name' })).sort).toBe('up');
    expect(searchCriteriaOf(at({ o: '-name' })).sort).toBe('down');
    expect(searchCriteriaOf(at({ o: 'unit' })).sort).toBeNull();
    const base = { q: '', page: 1, size: 20 as const };
    expect(searchStateOf(searchParamsOf({ ...base, sort: 'up' }))).toEqual({ o: 'name' });
    expect(searchStateOf(searchParamsOf({ ...base, sort: 'down' }))).toEqual({ o: '-name' });
    expect(searchCriteriaOf(searchParamsOf({ ...base, sort: 'down' })).sort).toBe('down');
  });

  it('is given to the list state as one setup, under the list’s own name', () => {
    const keep = { read: () => null, write: () => {} };
    const setup = searchSetup(keep, 'products');
    expect(setup.keep).toBe(keep);
    expect(setup.list).toBe('products');
    expect(setup.criteriaOf(at({ q: 'x' })).q).toBe('x');
    expect(setup.paramsOf({ q: 'x', page: 1, size: 20, sort: null }).has('f')).toBe(true);
    expect(setup.stateOf(at({ q: 'x', g: 1 }))).toEqual({ q: 'x' });
  });
});

describe('the typed words', () => {
  it('every typed word is among the words shown, folded; a phone is found by its digits from any typed form', () => {
    const shown = ['KH-001', 'Hùng Thịnh', '0900 000 001'];
    expect(holdsTyped('hung thinh', shown, '0900 000 001')).toBe(true);
    expect(holdsTyped('HÙNG kh-001', shown, '')).toBe(true);
    expect(holdsTyped('hung lan', shown, '')).toBe(false);
    expect(holdsTyped('', shown, '')).toBe(true);
    expect(holdsTyped(' \t ', [], '')).toBe(true);
    expect(holdsTyped('0900-000', ['x'], '0900 000 001')).toBe(true);
    expect(holdsTyped('+84900', ['x'], '0900 000 001')).toBe(true);
    expect(holdsTyped('0911', ['x'], '0900 000 001')).toBe(false);
    expect(holdsTyped('123', ['x'], '')).toBe(false);
    // a phone typed in groups is one phone: it never matches a number holding a group
    expect(holdsTyped('0900 000 001', ['DH-00001', 'DH-00000'], '0900 000 001')).toBe(true);
    expect(holdsTyped('0900 000 001', ['DH-00001 000 0900'], '')).toBe(false);
    expect(holdsTyped('- -', ['x'], '0900 000 001')).toBe(false);
  });
});

describe('what a searched select keeps', () => {
  const kept = (search: string, options: { label: string; value: string; phone?: string }[]) =>
    typedOptions({ options, search, limit: Infinity }).map(
      (one) => (one as { value: string }).value,
    );

  it('finds an option of digits and dashes typed in full; one with a phone keeps the phone’s rule', () => {
    const sizes = [
      { label: '40 - 41', value: 'a' },
      { label: '42 - 43', value: 'b' },
    ];
    expect(kept('40 - 41', sizes)).toEqual(['a']);
    expect(kept('40', sizes)).toEqual(['a']);
    expect(kept('', sizes)).toEqual(['a', 'b']);
    const buyers = [
      { label: 'DH 000 0900 001', value: 'other', phone: '0911 111 111' },
      { label: 'Hùng', value: 'hung', phone: '0900 000 001' },
    ];
    expect(kept('0900 000 001', buyers)).toEqual(['hung']);
  });
});

describe('the order of what a picker finds', () => {
  const rows = [
    { name: 'Gia Huy', code: 'KH-001', rest: 'Quận 12' },
    { name: 'Minh Quân', code: 'KH-002', rest: 'Thủ Đức' },
    { name: 'Lan Anh', code: 'QUAN-9', rest: 'Quận 1' },
  ];
  const found = (typed: string) =>
    namedFirst(typed, rows, (row) => [row.name, row.code]).map((row) => row.name);

  it('puts a name or a code that holds the words first, each group in its order, and loses none', () => {
    expect(found('Quân')).toEqual(['Minh Quân', 'Lan Anh', 'Gia Huy']);
    expect(found('minh quan')).toEqual(['Minh Quân', 'Gia Huy', 'Lan Anh']);
    expect(found('')).toEqual(['Gia Huy', 'Minh Quân', 'Lan Anh']);
  });
});
