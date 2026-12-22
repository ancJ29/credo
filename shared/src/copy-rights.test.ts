import { describe, expect, it } from 'vitest';
import {
  COPY_RIGHTS,
  copySentTo,
  versionSentTo,
  WITHHELD_DATA,
  WITHHELD_MARK,
  withheldVersion,
} from './copy-rights';
import { copyQuerySchema, dayCopy, LIST_COPIES } from './wire';

const ULID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const root = { root: true, permissions: {} };
const seeing = { root: false, permissions: { 'products.canView': true } };
const blind = { root: false, permissions: { 'products.canView': false } };

describe('Who each kind of copy is sent to', () => {
  it('sends the stock to who holds products.canView and the root, and every other copy to everybody', () => {
    expect(COPY_RIGHTS).toEqual({ stock: 'products.canView' });
    expect(copySentTo('stock', seeing)).toBe(true);
    expect(copySentTo('stock', root)).toBe(true);
    expect(copySentTo('stock', blind)).toBe(false);
    for (const name of [
      ...LIST_COPIES.filter((one) => one !== 'stock'),
      dayCopy('orders', '2026-12-22'),
    ]) {
      expect(copySentTo(name, blind)).toBe(true);
    }
  });

  it('marks the version of a copy read as empty, leaves a list no write has made, and the mark is a version the wire reads', () => {
    expect(withheldVersion(ULID)).toBe(`${ULID}.${WITHHELD_MARK}`);
    expect(withheldVersion('')).toBe('');
    expect(versionSentTo('stock', ULID, seeing)).toBe(ULID);
    expect(versionSentTo('stock', ULID, blind)).toBe(`${ULID}.w`);
    expect(versionSentTo('customers', ULID, blind)).toBe(ULID);
    for (const version of [`${ULID}.w`, `${ULID}.c.w`, `${ULID}.n.w`, `${ULID}.n`]) {
      expect(copyQuerySchema.safeParse({ version }).success).toBe(true);
    }
    expect(copyQuerySchema.safeParse({ version: `${ULID}.w.n` }).success).toBe(false);
    expect(WITHHELD_DATA).toEqual({ records: [] });
  });
});
