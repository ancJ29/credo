import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { idSchema, tokensFrom } from './ids';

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
    const sources = readdirSync(folder).filter((name) => !name.endsWith('.test.ts'));
    const held = sources.filter((name) =>
      /from 'ulid'|Date\.now|new Date\(\)|Math\.random|getRandomValues|randomUUID|from 'node:/.test(
        readFileSync(new URL(name, folder), 'utf8'),
      ),
    );

    expect(sources).toContain('ids.ts');
    expect(held).toEqual([]);
  });
});
