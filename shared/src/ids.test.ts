import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  FILED,
  filedIdSchema,
  filedKindOf,
  idSchema,
  isWrongDate,
  madeOn,
  newFiledId,
  tokensFrom,
} from './ids';

describe('An id is a ulid, and nothing else', () => {
  it('reads one as made, and refuses a uuid, small letters, a letter left out of the alphabet, another length and a time past the last', () => {
    const read = (id: unknown) => idSchema.safeParse(id).success;
    expect(read('01ARYZ6S41TSV4RRFFQ69G5FAV')).toBe(true);

    expect(read('3f2a91bc-0000-4000-8000-000000000001')).toBe(false);
    expect(read('01aryz6s41tsv4rrffq69g5fav')).toBe(false);
    for (const letter of 'ILOU') expect(read(`01ARYZ6S41TSV4RRFFQ69G5FA${letter}`)).toBe(false);
    expect(read('01ARYZ6S41TSV4RRFFQ69G5FA')).toBe(false);
    expect(read('01ARYZ6S41TSV4RRFFQ69G5FAVV')).toBe(false);
    expect(read('81ARYZ6S41TSV4RRFFQ69G5FAV')).toBe(false);
  });
});

describe('A filed id says the day it was made', () => {
  const ulid = '01ARYZ6S41TSV4RRFFQ69G5FAV';
  const id = newFiledId('orders', '2026-12-15', ulid);

  it('is its kind’s letter, the day as eight digits and a ulid, and the day is read back from it', () => {
    expect(id).toBe(`O20261215${ulid}`);
    expect(madeOn(id)).toBe('2026-12-15');
    expect(filedKindOf(id)).toBe('orders');
    expect(filedIdSchema('orders').safeParse(id).success).toBe(true);
    expect(FILED.orders).toBe('O');
  });

  it('is no id where the letter is no kind’s, the day does not exist, or the rest is no ulid', () => {
    for (const text of [
      ulid,
      `X20261215${ulid}`,
      `O20261340${ulid}`,
      `O20260230${ulid}`,
      `O20261215${ulid.slice(1)}`,
      `O20261215${ulid.toLowerCase()}`,
      `O2026121${ulid}`,
      '',
    ]) {
      expect(filedKindOf(text), text).toBe(null);
      expect(filedIdSchema('orders').safeParse(text).success, text).toBe(false);
    }
    expect(madeOn(ulid)).toBe(null);
    expect(madeOn(`O20260230${ulid}`)).toBe(null);
    // a letter no kind owns reads a day and still names no kind
    expect(madeOn(`X20261215${ulid}`)).toBe('2026-12-15');
  });

  it('keeps a delivery’s letter apart from an order’s: each is the other’s no id', () => {
    const delivery = newFiledId('deliveries', '2026-12-15', ulid);
    expect(delivery).toBe(`D20261215${ulid}`);
    expect(FILED.deliveries).toBe('D');
    expect(filedKindOf(delivery)).toBe('deliveries');
    expect(filedIdSchema('deliveries').safeParse(delivery).success).toBe(true);
    expect(filedIdSchema('orders').safeParse(delivery).success).toBe(false);
    expect(filedIdSchema('deliveries').safeParse(id).success).toBe(false);
  });
});

describe('A filed id’s day is held against the date it is made on', () => {
  const made = (day: string) => newFiledId('orders', day, '01ARYZ6S41TSV4RRFFQ69G5FAV');

  it('is wrong when it is more than one day from the date, either way, month and year ends too', () => {
    expect(isWrongDate(made('2026-12-15'), '2026-12-15')).toBe(false);
    expect(isWrongDate(made('2026-12-14'), '2026-12-15')).toBe(false);
    expect(isWrongDate(made('2026-12-16'), '2026-12-15')).toBe(false);
    expect(isWrongDate(made('2026-12-13'), '2026-12-15')).toBe(true);
    expect(isWrongDate(made('2026-12-17'), '2026-12-15')).toBe(true);
    expect(isWrongDate(made('2026-12-31'), '2027-01-01')).toBe(false);
    expect(isWrongDate(made('2026-12-30'), '2027-01-01')).toBe(true);
    expect(isWrongDate(made('2025-12-15'), '2026-12-15')).toBe(true);
  });
});

describe('The ids and the versions are made by what the caller hands in', () => {
  it('each call asks the maker for one, with nothing passed to it', () => {
    const asked: unknown[][] = [];
    const { newId, newVersion } = tokensFrom((...given: unknown[]) => {
      asked.push(given);
      return `made-${asked.length}`;
    });

    // As a list's `map` would call it: a ulid factory reads a first argument as the time.
    expect([7].map(newId)).toEqual(['made-1']);
    expect(newVersion()).toBe('made-2');
    expect(asked).toEqual([[], []]);
  });

  it('no file here imports ulid, reads a clock or draws at random: its caller hands those in', () => {
    const folder = new URL('.', import.meta.url);
    const sources = readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.endsWith('.test.ts'))
      .map((entry) => entry.name);
    const held = sources.filter((name) =>
      /from 'ulid'|Date\.now|new Date\(\)|Math\.random|getRandomValues|randomUUID|from 'node:/.test(
        readFileSync(new URL(name, folder), 'utf8'),
      ),
    );

    expect(sources).toContain('ids.ts');
    expect(held).toEqual([]);
  });
});

describe('A stock change’s id', () => {
  it('own-stock#1: has its own letter, filed by the day it was made, and is no order’s or delivery’s id', () => {
    const ulid = '01ARYZ6S41TSV4RRFFQ69G5FAV';
    const change = newFiledId('stockMoves', '2026-12-16', ulid);
    expect(change).toBe(`S20261216${ulid}`);
    expect(FILED.stockMoves).toBe('S');
    expect(filedKindOf(change)).toBe('stockMoves');
    expect(madeOn(change)).toBe('2026-12-16');
    expect(filedIdSchema('stockMoves').safeParse(change).success).toBe(true);
    expect(filedIdSchema('orders').safeParse(change).success).toBe(false);
    expect(
      filedIdSchema('stockMoves').safeParse(newFiledId('orders', '2026-12-16', ulid)).success,
    ).toBe(false);
  });
});
