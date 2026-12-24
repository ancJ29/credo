import { describe, expect, it } from 'vitest';
import {
  decodeState,
  encodeState,
  readState,
  STATE_KEY,
  statusesOf,
  textOf,
  writeState,
} from './addressState';

describe('a list’s state in its address', () => {
  it('is the minified JSON as base64url without padding, UTF-8 through, and reads back', () => {
    const state = { s: 'Nguyễn Đặng ~?&=#', f: { a: ['x'] } };
    const written = encodeState(state);
    expect(written).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(atob(written.replaceAll('-', '+').replaceAll('_', '/'))).toContain('{"s":"Nguy');
    expect(decodeState(written)).toEqual(state);
    // the legacy app's links start the same way
    expect(encodeState({ s: 1 }).startsWith('eyJz')).toBe(true);
  });

  it('uses - and _ for the two characters base64 would put + and / for', () => {
    const written = encodeState({ q: 'ÿþû?>>' });
    expect(decodeState(written)).toEqual({ q: 'ÿþû?>>' });
    const wide = encodeState({ q: '????>>>>' });
    expect(wide).not.toMatch(/[+/=]/);
    expect(wide).toMatch(/[-_]/);
  });

  it('reads anything that is not a base64url object as nothing', () => {
    for (const bad of ['!!', 'a', 'bm90IGpzb24', '_w', btoa('[1]'), btoa('7'), btoa('null')])
      expect(decodeState(bad)).toBeNull();
    expect(decodeState('')).toBeNull();
  });

  it('writes no f for an empty state, and reads f, none or a bad one', () => {
    expect(writeState({}).toString()).toBe('');
    const params = writeState({ q: 'a' });
    expect([...params.keys()]).toEqual([STATE_KEY]);
    expect(readState(params)).toEqual({ q: 'a' });
    expect(readState(new URLSearchParams('q=a'))).toEqual({});
    expect(readState(new URLSearchParams('f=!!'))).toEqual({});
  });

  it('takes a part as text only where it is a string', () => {
    expect(textOf('a')).toBe('a');
    expect(textOf(1)).toBeUndefined();
  });
});

describe('the statuses of a state', () => {
  it('are one text or a list of texts, and none for anything else', () => {
    expect(statusesOf('new')).toEqual(['new']);
    expect(statusesOf(['new', '', 3, 'done'])).toEqual(['new', 'done']);
    for (const none of ['', undefined, 3]) expect(statusesOf(none)).toEqual([]);
  });
});
