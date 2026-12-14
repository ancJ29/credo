import { describe, expect, it } from 'vitest';
import { KINDS } from './kinds';
import { type RecordKind, SCHEMA_VERSION, stamped, upgraded } from './schema-forms';

/** Every form of every kind, the kind's own and those of the kinds it holds, with where it is. */
function formsOf(name: string, kind: RecordKind): { where: string; version: string }[] {
  return [
    ...kind.forms.map(({ version }) => ({ where: name, version })),
    ...Object.entries(kind.holds ?? {}).flatMap(([key, held]) => formsOf(`${name}.${key}`, held)),
  ];
}

/** A record each later form's migration is shown on: the form before it, as the test writes it. */
const EXAMPLES: Record<string, Record<string, unknown>> = {};

describe('the kinds of record', () => {
  it('has a version once, in one list or across two, and in the format a date, a time and four hex digits', () => {
    const own = Object.entries(KINDS).flatMap(([name, kind]) =>
      kind.forms.map(({ version }) => ({ where: name, version })),
    );
    expect(own.length).toBeGreaterThanOrEqual(6);
    const seen = new Map<string, string>();
    for (const { where, version } of own) {
      expect(SCHEMA_VERSION.test(version), `${where} ${version}`).toBe(true);
      expect(seen.get(version), `${version} is in ${where} and in ${seen.get(version)}`).toBe(
        undefined,
      );
      seen.set(version, where);
    }
    // what a kind holds is another kind's list, so it adds no version of its own
    for (const [name, kind] of Object.entries(KINDS)) {
      for (const { version, where } of formsOf(name, kind)) {
        expect(seen.has(version), where).toBe(true);
      }
    }
  });

  it('has a first form that converts nothing and every later one a function', () => {
    for (const [name, kind] of Object.entries(KINDS)) {
      expect(kind.forms.length, name).toBeGreaterThan(0);
      expect(kind.forms[0].migrate, name).toBeNull();
      for (const form of kind.forms.slice(1)) {
        expect(typeof form.migrate, `${name} ${form.version}`).toBe('function');
      }
    }
  });

  it('shows every later form on an example, and runs it twice on a frozen record, with no clock and no randomness', () => {
    const clock = () => {
      throw new Error('a migration reads no clock');
    };
    const real = { now: Date.now, random: Math.random };
    Date.now = clock;
    Math.random = clock;
    try {
      for (const [name, kind] of Object.entries(KINDS)) {
        for (const [index, form] of kind.forms.entries()) {
          if (index === 0) continue;
          const example = EXAMPLES[`${name}:${form.version}`];
          expect(example, `${name} ${form.version} has an example`).toBeDefined();
          const frozen = Object.freeze({ ...example });
          const once = form.migrate?.(frozen);
          expect(form.migrate?.(frozen)).toEqual(once);
        }
      }
    } finally {
      Date.now = real.now;
      Math.random = real.random;
    }
  });

  it('reads and stamps a record of each kind with the kind’s newest form', () => {
    for (const [name, kind] of Object.entries(KINDS)) {
      const newest = kind.forms[kind.forms.length - 1].version;
      expect(stamped(kind, { id: 'a' }), name).toEqual({ id: 'a', schemaVersion: newest });
      expect(upgraded(kind, { id: 'a' }), name).toMatchObject({ id: 'a' });
    }
  });
});
