import { describe, expect, it } from 'vitest';
import { DICTIONARIES } from './index';
import { TERMS } from './terms';

/** Every string of a dictionary by its dotted path. */
const entriesOf = (group: object, at = ''): [string, string][] =>
  Object.entries(group).flatMap(([key, value]) =>
    typeof value === 'string'
      ? [[`${at}${key}`, value] as [string, string]]
      : entriesOf(value as object, `${at}${key}.`),
  );

const VI = entriesOf(DICTIONARIES.vi);

describe('the word list', () => {
  it.each(TERMS.map((term) => [term.thing, term] as const))(
    'Vietnamese words name %s one way: no variant is left',
    (_thing, term) => {
      const left = VI.filter(
        ([key, value]) =>
          term.variants.some((variant) => variant.test(value)) &&
          !(term.kept ?? []).some((kept) => key.startsWith(kept.at)),
      ).map(([key, value]) => `${key}: ${value}`);

      expect(left).toEqual([]);
    },
  );

  it('Each place a variant is kept still holds a value that has it, so a stale entry goes red', () => {
    const stale = TERMS.flatMap((term) =>
      (term.kept ?? [])
        .filter(
          (kept) =>
            !VI.some(
              ([key, value]) =>
                key.startsWith(kept.at) && term.variants.some((variant) => variant.test(value)),
            ),
        )
        .map((kept) => kept.at),
    );

    expect(stale).toEqual([]);
  });
});
