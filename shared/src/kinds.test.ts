import { describe, expect, it } from 'vitest';
import { FLOW_KINDS, isBehind, KINDS, pageForms } from './kinds';
import { newestOf, type RecordKind, SCHEMA_VERSION, stamped, upgraded } from './schema-forms';

/** Every form of every kind, the kind's own and those of the kinds it holds, with where it is. */
function formsOf(name: string, kind: RecordKind): { where: string; version: string }[] {
  return [
    ...kind.forms.map(({ version }) => ({ where: name, version })),
    ...Object.entries(kind.holds ?? {}).flatMap(([key, held]) => formsOf(`${name}.${key}`, held)),
  ];
}

/** A record each later form's migration is shown on: the form before it, as the test writes it. */
const EXAMPLES: Record<string, Record<string, unknown>> = {
  // the closed day of the form before it had no id of its own: its driver's is
  'closedDay:20261215-1105-c4d9': { driver: { id: 'd1', code: 'EMP-1', name: 'An' } },
};

/** The later forms that only add a shape or a field to be read, converting nothing: a `null` migration, named here
 * so that a later form with none stays a mistake everywhere else. */
const STAMP_ONLY = new Set([
  'order:20261219-1612-d4a9',
  'request:20261219-1612-e6b3',
  'product:20261220-1612-9c3e',
  'order:20261220-1630-3b7d',
  'request:20261220-1630-8e2a',
  'order:20261228-0004-3165',
  'request:20261228-0004-f426',
  'order:20261230-0904-2f2c',
  'order:20261230-1027-5bec',
  'order:20261231-1733-94bf',
  'order:20270101-1458-f06e',
  'order:20270102-1008-c04a',
  'request:20270101-1458-1d2b',
  'request:20261230-1045-df44',
  'request:20261230-0904-6239',
  'photo:20261230-0940-afed',
  'closedDay:20261220-1700-9c3e',
  'customer:20261228-1505-2b90',
]);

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

  it('has a first form that converts nothing and every later one a function, but the ones that only stamp a new shape', () => {
    for (const [name, kind] of Object.entries(KINDS)) {
      expect(kind.forms.length, name).toBeGreaterThan(0);
      expect(kind.forms[0].migrate, name).toBeNull();
      for (const form of kind.forms.slice(1)) {
        if (STAMP_ONLY.has(`${name}:${form.version}`)) {
          expect(form.migrate, `${name} ${form.version}`).toBeNull();
        } else {
          expect(typeof form.migrate, `${name} ${form.version}`).toBe('function');
        }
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
          if (index === 0 || STAMP_ONLY.has(`${name}:${form.version}`)) continue;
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

  it('lays only the newest version on a record of a kind whose later forms convert nothing, and on the customer’s copy in it', () => {
    const customer = { id: 'c1', code: 'KH-001', name: 'A', extra: {} };
    const walkIn = { walkIn: true, name: 'Khách lẻ', extra: {} };
    for (const kind of [KINDS.order, KINDS.request]) {
      expect(upgraded(kind, { id: 'x', customer })).toEqual({
        id: 'x',
        customer: { ...customer, schemaVersion: newestOf(KINDS.customer) },
        schemaVersion: newestOf(kind),
      });
      // a walk-in buyer holds no customer's form, so nothing of a customer's migrations reaches it
      expect(upgraded(kind, { id: 'x', customer: walkIn })).toMatchObject({
        customer: { walkIn: true, name: 'Khách lẻ' },
      });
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

describe('the forms a page says it knows', () => {
  it('says the newest form of each of the six kinds, in the one header text', () => {
    const header = pageForms();
    expect(header.split(',')).toHaveLength(Object.keys(KINDS).length);
    for (const [name, kind] of Object.entries(KINDS)) {
      expect(header).toContain(`${name}=${newestOf(kind)}`);
    }
  });

  it('is behind for a kind whose form is not the newest, or is none, and judges no call with no header', () => {
    const header = pageForms();
    for (const name of Object.keys(KINDS) as (keyof typeof KINDS)[]) {
      expect(isBehind(header, name), name).toBe(false);
      expect(isBehind(undefined, name), name).toBe(false);
      expect(
        isBehind(header.replace(`${name}=`, `${name}=19990101-0000-0000,x=`), name),
        name,
      ).toBe(true);
      expect(isBehind('', name), name).toBe(true);
    }
  });
});

describe('the kinds the flow engine runs', () => {
  it('own-statuses#2: are kinds of record under the same names, and every button they declare lands on a stage they name', () => {
    for (const [name, flow] of Object.entries(FLOW_KINDS)) {
      expect(Object.keys(KINDS), name).toContain(name);
      const stages = Object.keys(flow.stands);
      for (const stage of [...flow.starts, ...flow.ends]) expect(stages, name).toContain(stage);
      for (const { from, to } of Object.values(flow.buttons)) {
        for (const stage of [...from, to]) expect(stages, name).toContain(stage);
      }
    }
  });

  it("own-statuses#2: leave every stage where work goes on a way out, so a status there reaches an end by its stage's cancel", () => {
    for (const [name, flow] of Object.entries(FLOW_KINDS)) {
      for (const stage of Object.keys(flow.stands).filter((one) => !flow.ends.includes(one))) {
        const out = Object.values(flow.buttons).filter(
          ({ from, to, rule }) => !rule && from.includes(stage) && flow.ends.includes(to),
        );
        expect(out.length, `${name} ${stage}`).toBeGreaterThan(0);
      }
    }
  });
});
