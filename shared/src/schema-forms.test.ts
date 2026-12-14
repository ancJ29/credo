import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  newestOf,
  type RecordKind,
  SCHEMA_VERSION,
  schemaVersionSchema,
  stamped,
  storedRecordOf,
  upgraded,
} from './schema-forms';

const FIRST = '20261201-0900-aaaa';
const SECOND = '20261205-0900-bbbb';
// The list's order counts, never the date's: THIRD is dated before SECOND.
const THIRD = '20261103-0900-cccc';
const NAMED = '20261210-0900-dddd';

const kind: RecordKind = {
  forms: [
    { version: FIRST, migrate: null },
    {
      version: SECOND,
      migrate: (older) => ({ order: [...((older.order as string[]) ?? []), 'two'] }),
    },
    { version: THIRD, migrate: (older) => ({ order: [...(older.order as string[]), 'three'] }) },
  ],
};
const holder: RecordKind = {
  forms: [{ version: FIRST, migrate: null }],
  holds: { part: kind },
};

describe('schema forms', () => {
  it('names a version as a date, a time and four hex digits', () => {
    expect(schemaVersionSchema.safeParse(FIRST).success).toBe(true);
    for (const bad of ['20261214', '2026-12-14', '20261214-1432-7F3A', '20261214-1432-7f3', 1]) {
      expect(SCHEMA_VERSION.test(String(bad)), String(bad)).toBe(false);
    }
  });

  it('reads a record with no version as the first form and runs every later form in the list’s order', () => {
    const was = Object.freeze({ id: 'a' });
    expect(upgraded(kind, was)).toEqual({ id: 'a', order: ['two', 'three'], schemaVersion: THIRD });
    expect(upgraded(kind, { id: 'a', schemaVersion: FIRST })).toEqual({
      id: 'a',
      order: ['two', 'three'],
      schemaVersion: THIRD,
    });
    expect(upgraded(kind, { id: 'a', order: ['two'], schemaVersion: SECOND })).toEqual({
      id: 'a',
      order: ['two', 'three'],
      schemaVersion: THIRD,
    });
    expect(upgraded(kind, { id: 'a', schemaVersion: THIRD })).toEqual({
      id: 'a',
      schemaVersion: THIRD,
    });
  });

  it('is the same again: the record read twice is equal', () => {
    const once = upgraded(kind, { id: 'a' });
    expect(upgraded(kind, once)).toEqual(once);
  });

  it('leaves a record of a version it does not know as it is, and a value that is no record', () => {
    const newer = { id: 'a', schemaVersion: NAMED, order: ['later'] };
    expect(upgraded(kind, newer)).toEqual(newer);
    for (const other of [null, 'text', 4, [1]]) expect(upgraded(kind, other)).toBe(other);
  });

  it('gives only the fields a migration adds: an old field stays, and a migration cannot drop one', () => {
    const dropping: RecordKind = {
      forms: [
        { version: FIRST, migrate: null },
        { version: SECOND, migrate: () => ({ renamed: 1 }) },
      ],
    };
    expect(upgraded(dropping, { id: 'a', old: 1 })).toEqual({
      id: 'a',
      old: 1,
      renamed: 1,
      schemaVersion: SECOND,
    });
  });

  it('migrates a part it holds by that part’s own version', () => {
    const read = upgraded(holder, { id: 'o', part: { id: 'p' }, other: { id: 'q' } });
    expect(read).toEqual({
      id: 'o',
      part: { id: 'p', order: ['two', 'three'], schemaVersion: THIRD },
      other: { id: 'q' },
    });
    expect(upgraded(holder, { id: 'o', part: null })).toEqual({ id: 'o', part: null });
    const alone = { id: 'o', part: { id: 'p', schemaVersion: NAMED } };
    expect(upgraded(holder, alone)).toEqual(alone);
  });

  it('stamps the newest version on a record that has none and leaves any other, an unknown one too', () => {
    expect(newestOf(kind)).toBe(THIRD);
    expect(stamped(kind, { id: 'a' })).toEqual({ id: 'a', schemaVersion: THIRD });
    expect(stamped(kind, { id: 'a', schemaVersion: undefined })).toEqual({
      id: 'a',
      schemaVersion: THIRD,
    });
    const held = { id: 'a', schemaVersion: NAMED };
    expect(stamped(kind, held)).toBe(held);
  });

  it('reads a record by its schema loosely after migrating it', () => {
    const schema = z.strictObject({ id: z.string().max(2), order: z.array(z.string()).optional() });
    const read = storedRecordOf(kind, schema);
    expect(read.parse({ id: 'long id', later: 1 })).toEqual({
      id: 'long id',
      later: 1,
      order: ['two', 'three'],
      schemaVersion: THIRD,
    });
    expect(read.safeParse('text').success).toBe(false);
  });
});
