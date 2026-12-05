import { describe, expect, it } from 'vitest';
import { encodeState } from './addressState';
import {
  carriesSearch,
  holdsTyped,
  searchCriteriaOf,
  searchParamsOf,
  searchSetup,
  searchStateOf,
} from './listSearch';

const at = (state: object) => new URLSearchParams({ f: encodeState(state) });

describe('a list’s search, page and size in the address', () => {
  it('are read from and written to the address’s one f, with the staff list’s keys; a plain list has no f, and an f that is not a state reads as nothing set', () => {
    expect(searchCriteriaOf(at({ q: 'lan', g: 3, z: 50 }))).toEqual({
      q: 'lan',
      page: 3,
      size: 50,
    });
    expect(searchCriteriaOf(new URLSearchParams())).toEqual({ q: '', page: 1, size: 20 });
    expect(searchCriteriaOf(new URLSearchParams({ f: '!!' }))).toEqual({
      q: '',
      page: 1,
      size: 20,
    });
    expect(searchCriteriaOf(at({ q: 5, g: 'x', z: 7 }))).toEqual({ q: '', page: 1, size: 20 });

    const written = searchParamsOf({ q: 'hùng', page: 2, size: 100 });
    expect(searchCriteriaOf(written)).toEqual({ q: 'hùng', page: 2, size: 100 });
    expect([...written.keys()]).toEqual(['f']);
    expect(searchParamsOf({ q: '', page: 1, size: 20 }).toString()).toBe('');
    expect(searchStateOf(searchParamsOf({ q: 'a', page: 1, size: 50 }))).toEqual({ q: 'a', z: 50 });
    expect(searchStateOf(new URLSearchParams())).toEqual({});
  });

  it('is carried by an f alone', () => {
    expect(carriesSearch(at({ q: 'a' }))).toBe(true);
    expect(carriesSearch(new URLSearchParams('q=a&page=2'))).toBe(false);
  });

  it('is given to the list state as one setup, under the list’s own name', () => {
    const keep = { read: () => null, write: () => {} };
    const setup = searchSetup(keep, 'products');
    expect(setup.keep).toBe(keep);
    expect(setup.list).toBe('products');
    expect(setup.criteriaOf(at({ q: 'x' })).q).toBe('x');
    expect(setup.paramsOf({ q: 'x', page: 1, size: 20 }).has('f')).toBe(true);
    expect(setup.carriesState(at({ q: 'x' }))).toBe(true);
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
