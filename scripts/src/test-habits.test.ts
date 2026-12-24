import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { repoIo } from './counts';
import pinned from './test-habits.pinned.json' with { type: 'json' };

const REPO = fileURLToPath(new URL('../../', import.meta.url));

/** The tests and their helpers; this file holds the patterns' own cases, so it is left out. */
const TEST_FILE = /(\.test\.tsx?|\.spec\.ts)$|^(ui|bff)\/tests\/|^walk\/support\.ts$/;
const SELF = 'scripts/src/test-habits.test.ts';

/** A count typed against a list the app names in capitals: `expect(PERMISSIONS).toHaveLength(24)`. */
const NAMED = String.raw`(?:Object\.(?:keys|values|entries)\(\s*[A-Z][A-Z0-9_]{2,}\s*\)|\b[A-Z][A-Z0-9_]{2,}\b)`;
const TYPED_COUNT = new RegExp(
  String.raw`expect\(\s*${NAMED}(?:\s*\)\s*\.toHaveLength\(|\.(?:length|size)\s*\)\s*\.(?:toBe|toEqual)\()\s*[1-9]`,
  'g',
);

const typedCounts = (text: string) => text.match(TYPED_COUNT)?.length ?? 0;

/** Each test file that has some, with how many. */
function found(count: (text: string) => number) {
  const io = repoIo(REPO);
  const files = io.tracked().filter((path) => TEST_FILE.test(path) && path !== SELF);
  // A list that found nothing would quiet the checks below.
  expect(files.length).toBeGreaterThan(200);
  return Object.fromEntries(
    files.flatMap((path) => {
      const some = count(readFileSync(`${REPO}${path}`, 'utf8'));
      return some > 0 ? [[path, some]] : [];
    }),
  );
}

// `test-habits.pinned.json` holds what was there when each check came: a number there only gets smaller. A file
// that now has fewer takes the smaller number in the same commit; one that has none leaves the list.

describe('what a test may not do', () => {
  it('No test types the count of a list the app names, but where the pinned list says (qa.md rule 9)', () => {
    expect(found(typedCounts)).toEqual(pinned.typedCounts);
  });

  it('The pattern of a typed count reads each form, and not a count taken from the code', () => {
    for (const form of [
      'expect(PERMISSIONS).toHaveLength(24)',
      'expect(PERMISSIONS.length).toBe(24)',
      'expect(Object.keys(FILED_LISTS)).toHaveLength(3)',
      'expect(COPIES.size).toEqual(4)',
    ])
      expect(typedCounts(form), form).toBe(1);
    for (const form of [
      'expect(PERMISSIONS).toHaveLength(KEYS)',
      'expect(rows).toHaveLength(3)',
      'expect(PERMISSIONS).toHaveLength(0)',
    ])
      expect(typedCounts(form), form).toBe(0);
  });
});
