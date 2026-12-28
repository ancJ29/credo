import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import {
  ActivityError,
  ACTIONS,
  AUDIT_READ_TIMEOUT_MS,
  AUDIT_TIMEOUT_MS,
  createActivityClient,
  entryLine,
  HISTORY_PAGE,
  OPERATOR_ACTIONS,
  OWN_ACTIONS,
  ownActsReplySchema,
  ownHistoryReplySchema,
  OWN_ACTS,
  ownLineOf,
  PERSON_ACTIONS,
  UNSHOWN_ACTIONS,
  personActorId,
  personHistoryReplySchema,
  personLineOf,
  readEntriesByTarget,
  type ReadEntry,
} from './activity';
import { NO_FIELDS } from './fields';
import type { StaffSetup } from './staff';

describe('the action of a renamed passkey', () => {
  it('reads in words, is logged as a person’s own and shown on neither side of the person’s page', () => {
    expect(ACTIONS['employee.passkeyRename']).toBe('passkey renamed');
    expect(UNSHOWN_ACTIONS).toEqual(['employee.passkeyRename']);
  });
});

describe('the actions of a removed passkey', () => {
  it('one’s own removal and the root’s removal of all each read in words', () => {
    expect(ACTIONS['employee.passkeyRemove']).toBe('passkey removed');
    expect(ACTIONS['employee.passkeysRemove']).toBe('passkeys removed');
  });
});

type Call = { url: string; init: RequestInit };

function fake(...answers: (Response | Error)[]) {
  const calls: Call[] = [];
  const call: typeof fetch = (url, init) => {
    calls.push({ url: String(url instanceof Request ? url.url : url), init: init ?? {} });
    const answer = answers.shift() ?? new Response('{}', { status: 500 });
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  };
  return { calls, call };
}

const entry = {
  clientId: 'c1',
  actorId: 'root',
  action: 'customer.save',
  targetId: 't1',
  memo: {},
  timestamp: '2026-11-10T10:00:00.000Z',
} as const;

const client = (call: typeof fetch, timeoutMs?: number) =>
  createActivityClient({
    baseUrl: 'http://audit.test',
    key: 'write-key',
    fetch: call,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  });

describe('the audit client', () => {
  it('sends the batch under its key and takes a 201 as committed', async () => {
    const { calls, call } = fake(new Response('{"ids":["x"]}', { status: 201 }));
    await client(call).log([entry]);
    expect(calls[0]?.url).toBe('http://audit.test/api/activities');
    expect(new Headers(calls[0]?.init.headers).get('x-internal-access-key')).toBe('write-key');
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ activities: [entry] });
  });

  it('reads any answer but 201 as a refusal naming the status and no key', async () => {
    const { call } = fake(new Response('{}', { status: 401 }));
    const failure = await client(call)
      .log([entry])
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ActivityError);
    expect(failure).toMatchObject({
      status: 401,
      message: 'the audit service answered 401 to a write',
    });
    expect((failure as Error).message).not.toContain('write-key');
  });

  it('is not held past its bound: a service that never answers is an error with no status', async () => {
    expect(AUDIT_TIMEOUT_MS).toBe(600);
    const hanging: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const began = Date.now();
    await expect(client(hanging, 50).log([entry])).rejects.toMatchObject({ status: null });
    expect(Date.now() - began).toBeLessThan(AUDIT_TIMEOUT_MS);
  });

  it('mints a token for one client, and refuses a refusal or an answer in no known shape', async () => {
    const ok = fake(new Response('{"token":"tok","expiresAt":"x"}', { status: 200 }));
    expect(await client(ok.call).mintToken('c1')).toBe('tok');
    expect(JSON.parse(ok.calls[0]?.init.body as string)).toEqual({ clientId: 'c1' });
    const no = fake(new Response('{}', { status: 401 }));
    await expect(client(no.call).mintToken('c1')).rejects.toMatchObject({ status: 401 });
    const odd = fake(new Response('nope', { status: 200 }));
    await expect(client(odd.call).mintToken('c1')).rejects.toMatchObject({ status: null });
  });
});

const read = { readUrl: 'http://open.test', token: 'tok' };

describe('reading entries by record', () => {
  it('sends the token as a bearer and answers the entries as the service sent them', async () => {
    const body = {
      activities: [
        {
          id: 'a',
          clientId: 'c1',
          actorId: 'root',
          action: 'customer.save',
          targetId: 't 1',
          memo: {},
          createdAt: 'z',
        },
      ],
    };
    const { calls, call } = fake(new Response(JSON.stringify(body), { status: 200 }));
    expect(await readEntriesByTarget({ ...read, fetch: call }, 't 1')).toEqual(body.activities);
    expect(calls[0]?.url).toBe('http://open.test/api/activities/by-target/t%201');
    expect(new Headers(calls[0]?.init.headers).get('authorization')).toBe('Bearer tok');
  });

  it('refuses a refusal, a page in no known shape and a body that is not JSON', async () => {
    const text = fake(new Response('<html>', { status: 200 }));
    await expect(readEntriesByTarget({ ...read, fetch: text.call }, 't')).rejects.toMatchObject({
      status: null,
    });
    const no = fake(new Response('{}', { status: 401 }));
    await expect(readEntriesByTarget({ ...read, fetch: no.call }, 't')).rejects.toMatchObject({
      status: 401,
    });
    const odd = fake(new Response('{"activities":3}', { status: 200 }));
    await expect(readEntriesByTarget({ ...read, fetch: odd.call }, 't')).rejects.toMatchObject({
      status: null,
    });
  });
});

describe('a printed line', () => {
  const customer = (name: string) => ({
    id: demoId(1),
    code: 'KH-1',
    name,
    extra: {},
  });
  const base: ReadEntry = {
    id: 'a',
    clientId: 'c1',
    actorId: 'employee.7',
    action: 'customer.save',
    targetId: 't',
    memo: { by: 'Lan', before: customer('Mai'), after: customer('Mai Linh') },
    createdAt: '2026-11-10T10:00:00.000Z',
  };

  it('is the time, the person, what was done, the name before and after, and the fields that differ', () => {
    expect(entryLine(base)).toBe(
      '2026-11-10T10:00:00.000Z  Lan  customer saved  Mai -> Mai Linh  changed: name',
    );
  });

  it('leaves the form a record says it is in out of the fields that differ, as the save that stamps it changed nothing else', () => {
    const memo = {
      by: 'Lan',
      before: customer('Mai'),
      after: { ...customer('Mai'), schemaVersion: '20261214-1432-7f3a' },
    };
    expect(entryLine({ ...base, memo })).toBe(
      '2026-11-10T10:00:00.000Z  Lan  customer saved  Mai -> Mai',
    );
  });

  it('shows a create’s missing side as a dash, and calls the record new', () => {
    const created = { ...base, memo: { by: 'Lan', before: null, after: customer('Mai') } };
    expect(entryLine(created)).toBe('2026-11-10T10:00:00.000Z  Lan  customer saved  - -> Mai  new');
    const removed = { ...base, memo: { by: 'Lan', before: customer('Mai'), after: null } };
    expect(entryLine(removed)).toBe('2026-11-10T10:00:00.000Z  Lan  customer saved  Mai -> -');
  });

  it('shows who for every kind, and the names of the fields that changed for a record with no name', () => {
    const order = {
      ...base,
      actorId: 'employee.9',
      action: 'order.save' as const,
      memo: {
        by: 'Hoa',
        before: { total: 10, lines: [1], state: 'draft' },
        after: { total: 20, lines: [1], state: 'draft', extra: {} },
        outcome: 'saved',
      },
    };
    expect(entryLine(order)).toBe(
      '2026-11-10T10:00:00.000Z  Hoa  order saved  changed: extra, total',
    );
  });

  it('shows a refusal as refused, and a change with no record on either side as the act alone', () => {
    const refused = { ...base, memo: { by: 'Lan', before: null, outcome: 'refused' } };
    expect(entryLine(refused)).toBe('2026-11-10T10:00:00.000Z  Lan  customer saved  refused');
    const password = {
      ...base,
      action: 'employee.password' as const,
      memo: { by: 'Lan', before: null, after: null, outcome: 'saved' },
    };
    expect(entryLine(password)).toBe('2026-11-10T10:00:00.000Z  Lan  password changed');
  });

  it('shows a save that changed nothing, and a record that is no object, without a field list', () => {
    const same = { ...base, memo: { by: 'Lan', before: { a: 1 }, after: { a: 1 } } };
    expect(entryLine(same)).toBe('2026-11-10T10:00:00.000Z  Lan  customer saved');
    const list = { ...base, memo: { by: 'Lan', before: [1], after: [2] } };
    expect(entryLine(list)).toBe('2026-11-10T10:00:00.000Z  Lan  customer saved');
    const nameless = { ...base, memo: { by: 'Lan', before: { name: 7 }, after: { name: 8 } } };
    expect(entryLine(nameless)).toBe(
      '2026-11-10T10:00:00.000Z  Lan  customer saved  changed: name',
    );
  });

  it('prints a field’s name and never its value', () => {
    const secret = {
      ...base,
      memo: {
        by: 'Lan',
        before: { token: 'old-secret-value' },
        after: { token: 'new-secret-value' },
      },
    };
    const line = entryLine(secret);
    expect(line).toBe('2026-11-10T10:00:00.000Z  Lan  customer saved  changed: token');
    expect(line).not.toContain('secret-value');
  });

  it('falls back to the actor and the action as written when the memo or the action is unknown', () => {
    expect(entryLine({ ...base, memo: { odd: true }, action: 'thing.done' })).toBe(
      '2026-11-10T10:00:00.000Z  employee.7  thing.done',
    );
  });
});

describe('reading one record of one client under the key', () => {
  const entries = [
    {
      id: 'a',
      clientId: 'c 1',
      actorId: 'root',
      action: 'employee.save',
      targetId: 'p 1',
      memo: {},
      createdAt: 'z',
    },
  ];

  it('asks the keyed route for the path’s client and record, with the page asked for, and answers its cursor', async () => {
    const body = { activities: entries, nextCursor: 'abc' };
    const { calls, call } = fake(new Response(JSON.stringify(body), { status: 200 }));
    const page = await client(call).readTarget('c 1', 'p 1', { after: 'xyz', limit: HISTORY_PAGE });
    expect(page).toEqual({ entries, next: 'abc' });
    expect(calls[0]?.url).toBe(
      'http://audit.test/api/activities/of/c%201/by-target/p%201?limit=20&cursor=xyz',
    );
    expect(calls[0]?.init.method).toBe('GET');
    expect(new Headers(calls[0]?.init.headers).get('x-internal-access-key')).toBe('write-key');
  });

  it('asks for no page by default, and the last page has no cursor', async () => {
    const { calls, call } = fake(
      new Response(JSON.stringify({ activities: entries }), { status: 200 }),
    );
    expect(await client(call).readTarget('c', 'p')).toEqual({ entries, next: null });
    expect(calls[0]?.url).toBe('http://audit.test/api/activities/of/c/by-target/p?');
  });

  it('refuses a refusal, a page in no known shape and a body that is not JSON', async () => {
    const no = fake(new Response('{}', { status: 400 }));
    await expect(client(no.call).readTarget('c', 'p')).rejects.toMatchObject({
      status: 400,
      message: 'the audit service answered 400 to a read',
    });
    const odd = fake(new Response('{"activities":3}', { status: 200 }));
    await expect(client(odd.call).readTarget('c', 'p')).rejects.toMatchObject({ status: null });
    const text = fake(new Response('<html>', { status: 200 }));
    await expect(client(text.call).readTarget('c', 'p')).rejects.toMatchObject({ status: null });
  });

  it('has a bound of its own, longer than a write’s, and is not held past it', async () => {
    expect(AUDIT_READ_TIMEOUT_MS).toBe(5_000);
    expect(AUDIT_READ_TIMEOUT_MS).toBeGreaterThan(AUDIT_TIMEOUT_MS);
    const hanging: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const slow = createActivityClient({
      baseUrl: 'http://audit.test',
      key: 'k',
      fetch: hanging,
      timeoutMs: 1,
      readTimeoutMs: 50,
    });
    const began = Date.now();
    await expect(slow.readTarget('c', 'p')).rejects.toMatchObject({ status: null });
    expect(Date.now() - began).toBeGreaterThanOrEqual(40);
  });

  it('takes the read bound from the constant when none is given', async () => {
    const seen: (AbortSignal | null | undefined)[] = [];
    const call: typeof fetch = (_url, init) => {
      seen.push(init?.signal);
      return Promise.resolve(new Response('{"activities":[]}', { status: 200 }));
    };
    await createActivityClient({ baseUrl: 'http://a.test', key: 'k', fetch: call }).readTarget(
      'c',
      'p',
    );
    expect(seen[0]).toBeInstanceOf(AbortSignal);
  });
});

describe('a line of a person’s history', () => {
  const person = {
    id: demoId(1),
    code: 'EMP-1',
    name: 'Mai',
    department: { id: demoId(11), name: 'Kho' },
    position: { id: demoId(22), name: 'Trưởng' },
    permissions: {},
    archived: false,
    extra: {},
  };
  const setup = (over: Partial<StaffSetup> = {}): StaffSetup => ({
    departments: [],
    positions: [],
    extra: {},
    ...over,
  });
  const own = {
    key: 'size',
    label: { vi: 'Cỡ áo', en: 'Shirt size' },
    kind: 'text' as const,
    options: [],
    inList: false,
  };
  const entry = (action: string, memo: unknown): ReadEntry => ({
    id: 'e1',
    clientId: 'c1',
    actorId: 'root',
    action,
    targetId: person.id,
    memo,
    createdAt: '2026-11-28T10:00:00.000Z',
  });
  const saved = (before: unknown, after: unknown, by = 'Lan') =>
    entry('employee.save', { by, before, after, outcome: 'saved' });
  const viewer = {
    setup: setup({ fields: { ...NO_FIELDS, avatar: true, email: true, qr: true, passkey: true } }),
    root: true,
    sees: true,
  };

  it('names the acts done to a person and no other', () => {
    for (const action of PERSON_ACTIONS) {
      expect(personLineOf(entry(action, { by: 'Lan', before: null, after: null }), viewer)).toEqual(
        { id: 'e1', action, by: 'Lan', at: '2026-11-28T10:00:00.000Z' },
      );
    }
    expect(personLineOf(entry('customer.save', { by: 'Lan' }), viewer)).toBeNull();
    expect(personLineOf(entry('staff.setup', { by: 'Lan' }), viewer)).toBeNull();
    expect(personLineOf(entry('customer.setup', { by: 'Lan' }), viewer)).toBeNull();
    expect(personLineOf(entry('product.setup', { by: 'Lan' }), viewer)).toBeNull();
    expect(personLineOf(entry('order.setup', { by: 'Lan' }), viewer)).toBeNull();
    expect(personLineOf(entry('delivery.setup', { by: 'Lan' }), viewer)).toBeNull();
    expect(personLineOf(entry('employee.passkeyRename', { by: 'Lan' }), viewer)).toBeNull();
  });

  it('gives the id of the person who did the act, and none for the owner with no person or an operator', () => {
    const made = entry('employee.code', { by: 'Lan', before: null, after: null });
    expect(personLineOf({ ...made, actorId: 'employee.p1' }, viewer)).toMatchObject({
      by: 'Lan',
      byId: 'p1',
    });
    for (const actorId of ['root', 'operator.o1', 'employee.']) {
      expect(personLineOf({ ...made, actorId }, viewer)).not.toHaveProperty('byId');
    }
  });

  it('names no act on an item the company switched off, and the QR and passkey acts to the root alone', () => {
    const act = (name: string, who: { setup: StaffSetup; root: boolean; sees: boolean }) =>
      personLineOf(entry(name, { by: 'Lan', before: null, after: null }), who);
    const kept = [
      'employee.photo',
      'employee.email',
      'employee.qr',
      'employee.invite',
      'employee.passkey',
    ] as const;
    const off = NO_FIELDS;
    const on = { ...NO_FIELDS, avatar: true, email: true, qr: true, passkey: true };
    for (const [name, item] of [
      ['employee.photo', 'avatar'],
      ['employee.email', 'email'],
      ['employee.qr', 'qr'],
      ['employee.invite', 'qr'],
      ['employee.passkey', 'passkey'],
      ['employee.passkeyRemove', 'passkey'],
      ['employee.passkeysRemove', 'passkey'],
    ] as const) {
      expect(
        act(name, { setup: setup({ fields: { ...on, [item]: false } }), root: true, sees: true }),
      ).toBeNull();
      expect(act(name, { setup: setup({ fields: on }), root: true, sees: true })?.action).toBe(
        name,
      );
    }
    // the acts that name no item show whatever is switched off
    for (const name of ['employee.create', 'employee.code', 'employee.password']) {
      expect(act(name, { setup: setup({ fields: off }), root: false, sees: true })?.action).toBe(
        name,
      );
    }
    // a manager who is not the root reads the photo and email lines, not the QR and passkey ones
    for (const name of kept) {
      const seen = act(name, { setup: setup({ fields: on }), root: false, sees: true });
      expect(seen === null).toBe(
        name === 'employee.qr' || name === 'employee.invite' || name === 'employee.passkey',
      );
    }
    for (const name of ['employee.passkeyRemove', 'employee.passkeysRemove']) {
      expect(act(name, { setup: setup({ fields: on }), root: false, sees: true })).toBeNull();
    }
  });

  it('drops a refused attempt, and a memo in no known shape', () => {
    expect(
      personLineOf(entry('employee.code', { by: 'Lan', before: null, outcome: 'refused' }), viewer),
    ).toBeNull();
    expect(personLineOf(entry('employee.code', 'odd'), viewer)).toBeNull();
    expect(personLineOf(entry('employee.code', { before: null }), viewer)).toBeNull();
  });

  it('names a save’s fields in the page’s order, never a value', () => {
    const full = setup({
      fields: {
        ...NO_FIELDS,
        personalPhone: true,
        shortName: true,
        idCard: true,
        licence: true,
        startDate: true,
        birthDate: true,
        address: true,
      },
      customFields: [own],
    });
    const before = { ...person, extra: { phone: '1', note: 'a', size: 'M', address: 'x' } };
    const after = {
      ...person,
      name: 'Mai Linh',
      code: 'NV-9',
      shortName: 'Linh',
      department: null,
      position: { ...person.position, name: 'Trưởng ca' },
      permissions: { 'staff.canView': true },
      personal: {
        idCard: '000123456789',
        licence: { number: 'B2' },
        startDate: '2026-01-01',
        birthDate: '1990-01-01',
        address: 'y',
      },
      extra: { phone: '2', personalPhone: '3', note: 'b', size: 'L' },
    };
    const line = personLineOf(saved(before, after), { setup: full, root: true, sees: true });
    expect(line?.changed).toEqual([
      'name',
      'code',
      'shortName',
      'department',
      'idCard',
      'licence',
      'startDate',
      'birthDate',
      'address',
      'phone',
      'personalPhone',
      'note',
      { own: 'size', label: own.label },
      'permissions',
    ]);
    expect(JSON.stringify(line)).not.toMatch(
      /Mai Linh|Linh|Trưởng ca|000123456789|B2|"2"|"3"|"b"|"L"|"y"/,
    );
    expect(personHistoryReplySchema.safeParse({ lines: [line], next: null }).success).toBe(true);
  });

  it('names a change under a key an own field holds as the own field, never as the personal item', () => {
    const held = { ...own, key: 'address' };
    const withHeld = setup({
      fields: { ...NO_FIELDS, address: true },
      customFields: [held],
    });
    const line = personLineOf(
      saved({ ...person, extra: { address: 'x' } }, { ...person, extra: { address: 'y' } }),
      { setup: withHeld, root: true, sees: true },
    );
    expect(line?.changed).toEqual([{ own: 'address', label: held.label }]);
  });

  it('names no unit renamed, no switched-off item, no removed field, no unknown key, and permissions to the root alone', () => {
    const before = { ...person, extra: { phone: '1', personalPhone: 'p', gone: 'g', secret: 's' } };
    const after = {
      ...person,
      department: { ...person.department, name: 'Kho mới' },
      permissions: { 'staff.canView': true },
      extra: {
        phone: '1',
        personalPhone: 'q',
        gone: 'h',
        secret: 't',
        startDate: '2026-01-01',
        size: 'L',
      },
    };
    const nothing = personLineOf(saved(before, after), { setup: setup(), root: false, sees: true });
    expect(nothing).toEqual({
      id: 'e1',
      action: 'employee.save',
      by: 'Lan',
      at: '2026-11-28T10:00:00.000Z',
    });
    const root = personLineOf(saved(before, after), { setup: setup(), root: true, sees: true });
    expect(root?.changed).toEqual(['permissions']);
  });

  it('names a personal item only to who sees it, and only while the company keeps it', () => {
    const on = setup({
      fields: {
        ...NO_FIELDS,
        shortName: true,
        idCard: true,
        licence: true,
        startDate: true,
        birthDate: true,
        address: true,
      },
    });
    const before = {
      ...person,
      shortName: 'Lan',
      personal: { idCard: '000123456789', birthDate: '1990-01-01' },
    };
    const after = {
      ...person,
      shortName: 'Lan T',
      personal: {
        idCard: '000123456780',
        licence: { class: 'B2' },
        startDate: '2026-01-01',
        birthDate: '1990-01-01',
        address: 'y',
      },
    };
    const names = (who: { sees: boolean; fields?: typeof on }) =>
      personLineOf(saved(before, after), {
        setup: who.fields ?? on,
        root: false,
        sees: who.sees,
      })?.changed;
    // who sees it: the short name, the items changed, the birth date left as it was not among them
    expect(names({ sees: true })).toEqual([
      'shortName',
      'idCard',
      'licence',
      'startDate',
      'address',
    ]);
    // who does not: the short name alone
    expect(names({ sees: false })).toEqual(['shortName']);
    // an item switched off is named to no one
    const off = setup({
      fields: { ...NO_FIELDS, idCard: true },
    });
    expect(names({ sees: true, fields: off })).toEqual(['idCard']);
  });

  it('shows a save that changed nothing, and one whose records are in no known shape, as a save alone', () => {
    expect(personLineOf(saved(person, { ...person }), viewer)?.changed).toBeUndefined();
    const full = setup({
      fields: {
        ...NO_FIELDS,
        personalPhone: true,
        startDate: true,
        birthDate: true,
        address: true,
      },
      customFields: [own],
    });
    expect(
      personLineOf(saved(person, { ...person }), { setup: full, root: true, sees: true })?.changed,
    ).toBeUndefined();
    expect(personLineOf(saved(person, 'odd'), viewer)?.changed).toBeUndefined();
    expect(personLineOf(saved('odd', person), viewer)?.changed).toBeUndefined();
    expect(personLineOf(saved(person, { ...person, department: null }), viewer)?.changed).toEqual([
      'department',
    ]);
    expect(personLineOf(saved(person, { ...person, position: null }), viewer)?.changed).toEqual([
      'position',
    ]);
  });

  it('refuses a reply that carries a value', () => {
    const line = { id: 'a', action: 'employee.save', by: 'Lan', at: 'z' };
    expect(personHistoryReplySchema.safeParse({ lines: [line], next: null }).success).toBe(true);
    expect(
      personHistoryReplySchema.safeParse({
        lines: [{ ...line, changed: ['phone'], value: '0901' }],
        next: null,
      }).success,
    ).toBe(false);
    expect(
      personHistoryReplySchema.safeParse({ lines: [{ ...line, changed: ['0901234'] }], next: null })
        .success,
    ).toBe(false);
  });
});

describe('reading what one actor did under the key', () => {
  it('asks the keyed by-actor route for the path’s client and actor, and answers its cursor', async () => {
    const entries = [
      {
        id: 'a',
        clientId: 'c 1',
        actorId: personActorId('p 1'),
        action: 'customer.save',
        targetId: null,
        memo: {},
        createdAt: 'z',
      },
    ];
    const { calls, call } = fake(
      new Response(JSON.stringify({ activities: entries, nextCursor: 'abc' }), { status: 200 }),
    );
    const page = await client(call).readActor('c 1', personActorId('p 1'), {
      after: 'xyz',
      limit: HISTORY_PAGE,
    });
    expect(page).toEqual({ entries, next: 'abc' });
    expect(calls[0]?.url).toBe(
      'http://audit.test/api/activities/of/c%201/by-actor/employee.p%201?limit=20&cursor=xyz',
    );
    const no = fake(new Response('{}', { status: 400 }));
    await expect(client(no.call).readActor('c', 'a')).rejects.toMatchObject({ status: 400 });
  });
});

describe('what a person did', () => {
  const self = demoId(1);
  const other = demoId(2);
  const setup = (fields: Partial<NonNullable<StaffSetup['fields']>> = {}): StaffSetup => ({
    departments: [],
    positions: [],
    extra: {},
    fields: { ...NO_FIELDS, avatar: true, ...fields },
  });
  const entry = (action: string, memo: unknown, targetId: string | null = null): ReadEntry => ({
    id: 'e1',
    clientId: 'c1',
    actorId: personActorId(self),
    action,
    targetId,
    memo,
    createdAt: '2026-11-28T10:00:00.000Z',
  });
  const viewer = { setup: setup(), root: false, sees: true, self };
  const memo = { by: 'Lan', before: null, after: null };
  const person = (name: string) => ({
    id: other,
    code: 'EMP-2',
    name,
    department: null,
    position: null,
    permissions: {},
    archived: false,
    extra: {},
  });

  it('names the actor of a person by one rule', () => {
    expect(personActorId('p1')).toBe('employee.p1');
  });

  it('holds every action of the log as a person’s own or the operator’s, and none as both', () => {
    const all = Object.keys(ACTIONS).sort();
    expect([...OWN_ACTIONS, ...UNSHOWN_ACTIONS, ...OPERATOR_ACTIONS].sort()).toEqual(all);
    expect(OPERATOR_ACTIONS.every((action) => action.startsWith('client.'))).toBe(true);
    expect(OWN_ACTIONS.some((action) => action.startsWith('client.'))).toBe(false);
  });

  it('marks a driver’s report and a cancel of an order’s rest, and no other cancel', () => {
    const cancel = (action: string, after: object) =>
      ownLineOf(entry(action, { ...memo, after }, 'rec-1'), viewer);
    expect(cancel('delivery.cancel', { failed: true })).toMatchObject({ failed: true });
    expect(cancel('delivery.cancel', {})).not.toHaveProperty('failed');
    expect(cancel('order.cancel', { state: 'fulfilled' })).toMatchObject({ rest: true });
    expect(cancel('order.cancel', { state: 'cancelled' })).not.toHaveProperty('rest');
  });

  it('gives the act alone for every kind but a person, and none for the operator’s', () => {
    for (const action of OWN_ACTIONS.filter((name) => !name.startsWith('employee.'))) {
      expect(ownLineOf(entry(action, memo, 'rec-1'), viewer)).toEqual({
        id: 'e1',
        action,
        at: '2026-11-28T10:00:00.000Z',
      });
    }
    for (const action of OPERATOR_ACTIONS) {
      expect(ownLineOf(entry(action, memo), viewer)).toBeNull();
    }
    expect(ownLineOf(entry('mystery.act', memo), viewer)).toBeNull();
    expect(ownLineOf(entry('employee.passkeyRename', memo), viewer)).toBeNull();
  });

  it('names the record an act was on by its code, to a viewer who may open the orders’ pages, read from the memo as saved and else as it was', () => {
    const office = { ...viewer, opens: () => true };
    const day = '2026-11-04';
    const line = (
      action: string,
      record: unknown,
      id = 'rec-1',
      side: 'after' | 'before' = 'after',
    ) =>
      ownLineOf(entry(action, { by: 'Lan', before: null, after: null, [side]: record }, id), office)
        ?.ref;

    expect(line('order.confirm', { number: 'DH-1', day })).toEqual({
      kind: 'order',
      id: 'rec-1',
      code: 'DH-1',
      day,
    });
    expect(line('delivery.deliver', { number: 'GH-2', day })).toEqual({
      kind: 'delivery',
      id: 'rec-1',
      code: 'GH-2',
      day,
    });
    expect(line('delivery.day', { number: 'GH-2', day })).toEqual({
      kind: 'delivery',
      id: 'rec-1',
      code: 'GH-2',
      day,
    });
    expect(line('customer.save', { code: 'KH-3' })).toEqual({
      kind: 'customer',
      id: 'rec-1',
      code: 'KH-3',
    });
    expect(line('product.create', { code: 'SP-4' }, 'rec-2', 'before')).toEqual({
      kind: 'product',
      id: 'rec-2',
      code: 'SP-4',
    });
    expect(line('reconciliation.close', { day, driver: { id: 'd1', code: 'TX-5' } })).toEqual({
      kind: 'driverDay',
      id: 'd1',
      code: 'TX-5',
      day,
    });
    expect(
      ownHistoryReplySchema.safeParse({
        lines: [
          ownLineOf(
            entry('order.confirm', { ...memo, after: { number: 'DH-1', day } }, 'rec-1'),
            office,
          ),
        ],
        next: null,
      }).success,
    ).toBe(true);
  });

  it('reads a customer’s and a product’s delete as the person’s own act and carries the code it had, to a viewer who may open that kind alone', () => {
    const office = { ...viewer, opens: () => true };
    expect(ACTIONS['customer.delete']).toBe('customer deleted');
    expect(ACTIONS['product.delete']).toBe('product deleted');
    for (const [action, kind] of [
      ['customer.delete', 'customer'],
      ['product.delete', 'product'],
    ] as const) {
      const deleted = entry(action, { by: 'Lan', before: { code: 'KH-3' }, after: null }, 'rec-1');
      expect(ownLineOf(deleted, office)).toEqual({
        id: 'e1',
        action,
        at: '2026-11-28T10:00:00.000Z',
        ref: { kind, id: 'rec-1', code: 'KH-3' },
      });
      expect(ownLineOf(deleted, { ...viewer, opens: () => false })).toEqual({
        id: 'e1',
        action,
        at: '2026-11-28T10:00:00.000Z',
      });
    }
  });

  it('own-stock#13: reads a count as the person’s own act on the product, carrying its code to a viewer who may open products', () => {
    expect(ACTIONS['product.count']).toBe('product counted');
    const counted = entry(
      'product.count',
      { by: 'Lan', before: { code: 'VT-1', hand: 0 }, after: { code: 'VT-1', hand: 10_000 } },
      'rec-1',
    );
    expect(ownLineOf(counted, { ...viewer, opens: () => true })).toEqual({
      id: 'e1',
      action: 'product.count',
      at: '2026-11-28T10:00:00.000Z',
      ref: { kind: 'product', id: 'rec-1', code: 'VT-1' },
    });
  });

  it('goods-in: reads goods received as the person’s own act on the product, carrying its code', () => {
    expect(ACTIONS['product.receive']).toBe('goods received');
    const received = entry(
      'product.receive',
      { by: 'Lan', before: { code: 'VT-1', hand: 0 }, after: { code: 'VT-1', hand: 2_000 } },
      'rec-1',
    );
    expect(ownLineOf(received, { ...viewer, opens: () => true })).toEqual({
      id: 'e1',
      action: 'product.receive',
      at: '2026-11-28T10:00:00.000Z',
      ref: { kind: 'product', id: 'rec-1', code: 'VT-1' },
    });
  });

  it('failed-back: reads goods received back as the person’s own act on the order', () => {
    expect(ACTIONS['order.received-back']).toBe('goods received back');
    const back = entry(
      'order.received-back',
      { by: 'Lan', before: null, after: { number: 'DH-1', day: '2026-11-04' } },
      'o-1',
    );
    expect(ownLineOf(back, { ...viewer, opens: () => true })).toMatchObject({
      action: 'order.received-back',
      ref: { kind: 'order', id: 'o-1', code: 'DH-1', day: '2026-11-04' },
    });
  });

  it('customer-return: reads a customer’s return as the person’s own act on the order', () => {
    expect(ACTIONS['order.return']).toBe('goods returned by a customer');
    const back = entry(
      'order.return',
      { by: 'Lan', before: null, after: { number: 'DH-1', day: '2026-11-04' } },
      'o-1',
    );
    expect(ownLineOf(back, { ...viewer, opens: () => true })).toMatchObject({
      action: 'order.return',
      ref: { kind: 'order', id: 'o-1', code: 'DH-1', day: '2026-11-04' },
    });
  });

  it('links a record only for who may open that kind: a viewer who sees customers and not orders gets the customer’s code and the order’s act alone', () => {
    const day = '2026-11-04';
    const sees = { ...viewer, opens: (kind: string) => kind === 'customer' };
    const line = (action: string, after: unknown) =>
      ownLineOf(entry(action, { ...memo, after }, 'rec-1'), sees);

    expect(line('customer.save', { code: 'KH-3' })).toHaveProperty('ref.code', 'KH-3');
    for (const [action, after] of [
      ['order.confirm', { number: 'DH-1', day }],
      ['delivery.deliver', { number: 'GH-2', day }],
      ['product.create', { code: 'SP-4' }],
      ['reconciliation.close', { day, driver: { id: 'd1', code: 'TX-5' } }],
    ] as const) {
      expect(line(action, after), action).not.toHaveProperty('ref');
    }
  });

  it('gives the act alone where the viewer may not open the pages, there is no target, or the memo holds no code', () => {
    const office = { ...viewer, opens: () => true };
    const day = '2026-11-04';
    const withMemo = (action: string, after: unknown, target: string | null = 'rec-1') =>
      ownLineOf(entry(action, { ...memo, after }, target), office);

    expect(
      ownLineOf(
        entry('order.confirm', { ...memo, after: { number: 'DH-1', day } }, 'rec-1'),
        viewer,
      ),
    ).not.toHaveProperty('ref');
    expect(withMemo('order.confirm', { number: 'DH-1', day }, null)).not.toHaveProperty('ref');
    expect(withMemo('customer.save', { name: 'no code' })).not.toHaveProperty('ref');
    expect(withMemo('order.confirm', { number: 'DH-1' })).not.toHaveProperty('ref');
    expect(withMemo('order.confirm', { day })).not.toHaveProperty('ref');
    expect(withMemo('reconciliation.close', { day })).not.toHaveProperty('ref');
    expect(withMemo('staff.setup', { code: 'x' })).not.toHaveProperty('ref');
  });

  it('words-details#12: leaves out the cancel a day’s close wrote for each delivery, since the close’s own line says it, and keeps a cancel by hand', () => {
    const cancel = { by: 'Lan', before: null, after: { number: 'GH-1', day: '2026-11-04' } };
    expect(
      ownLineOf(entry('delivery.cancel', { ...cancel, byClose: true }, 'd1'), viewer),
    ).toBeNull();
    expect(ownLineOf(entry('delivery.cancel', cancel, 'd1'), viewer)).toEqual({
      id: 'e1',
      action: 'delivery.cancel',
      at: '2026-11-28T10:00:00.000Z',
    });
    expect(ownLineOf(entry('reconciliation.close', cancel, 'd1'), viewer)).toMatchObject({
      action: 'reconciliation.close',
    });
  });

  it('drops a refused attempt and a memo in no known shape', () => {
    expect(ownLineOf(entry('customer.save', { ...memo, outcome: 'refused' }), viewer)).toBeNull();
    expect(ownLineOf(entry('customer.save', 'odd'), viewer)).toBeNull();
    expect(ownLineOf(entry('customer.save', { before: null }), viewer)).toBeNull();
  });

  it('names no act on an item the company switched off, and the QR and passkey acts to the root alone', () => {
    const on = { avatar: true, email: true, qr: true, passkey: true };
    for (const [action, item] of [
      ['employee.photo', 'avatar'],
      ['employee.email', 'email'],
      ['employee.qr', 'qr'],
      ['employee.passkey', 'passkey'],
      ['employee.passkeyRemove', 'passkey'],
      ['employee.passkeysRemove', 'passkey'],
    ] as const) {
      const at = (fields: Partial<NonNullable<StaffSetup['fields']>>, root: boolean) =>
        ownLineOf(entry(action, memo, other), { ...viewer, setup: setup(fields), root });
      expect(at({ ...on, [item]: false }, true)).toBeNull();
      expect(at(on, true)?.action).toBe(action);
      expect(at(on, false) === null).toBe(item === 'qr' || item === 'passkey');
    }
  });

  it('shows the passkey acts on the viewer’s own record to them when they read their own acts, never on another’s, and never to a reader of another person’s acts', () => {
    const mine = { ...viewer, setup: setup({ passkey: true }), root: false, own: true };

    expect(ownLineOf(entry('employee.passkey', memo, self), mine)?.action).toBe('employee.passkey');
    expect(ownLineOf(entry('employee.passkeyRemove', memo, self), mine)?.action).toBe(
      'employee.passkeyRemove',
    );
    expect(ownLineOf(entry('employee.passkey', memo, other), mine)).toBeNull();
    expect(ownLineOf(entry('employee.qr', memo, self), mine)).toBeNull();
    expect(ownLineOf(entry('employee.passkey', memo, self), { ...mine, own: false })).toBeNull();
    expect(ownLineOf(entry('employee.passkey', memo), mine)).toBeNull();
    expect(
      ownLineOf(entry('employee.passkey', memo, self), {
        ...mine,
        setup: setup({ passkey: false }),
      }),
    ).toBeNull();
  });

  it('carries the other person’s id for an act on them, and none for an act on oneself', () => {
    expect(ownLineOf(entry('employee.code', memo, other), viewer)?.target).toBe(other);
    expect(ownLineOf(entry('employee.code', memo, self), viewer)).not.toHaveProperty('target');
    expect(ownLineOf(entry('employee.import', memo), viewer)).not.toHaveProperty('target');
  });

  it('names the fields a save changed, never a value, and the permissions to the root alone', () => {
    const before = person('Mai');
    const after = { ...person('Mai Linh'), permissions: { 'staff.canView': true } };
    const saved = entry('employee.save', { ...memo, before, after }, other);
    expect(ownLineOf(saved, viewer)?.changed).toEqual(['name']);
    expect(ownLineOf(saved, { ...viewer, root: true })?.changed).toEqual(['name', 'permissions']);
    expect(JSON.stringify(ownLineOf(saved, viewer))).not.toContain('Linh');
    const same = entry('employee.save', { ...memo, before, after: before }, other);
    expect(ownLineOf(same, viewer)).not.toHaveProperty('changed');
    expect(
      ownLineOf(entry('employee.create', { ...memo, after }, other), viewer),
    ).not.toHaveProperty('changed');
  });

  it('refuses a reply that carries a value or a record’s name', () => {
    const line = { id: 'a', action: 'customer.save', at: 'z' };
    expect(ownHistoryReplySchema.safeParse({ lines: [line], next: null }).success).toBe(true);
    for (const extra of [{ name: 'Acme' }, { value: '0901' }]) {
      expect(
        ownHistoryReplySchema.safeParse({ lines: [{ ...line, ...extra }], next: null }).success,
      ).toBe(false);
    }
    expect(
      ownHistoryReplySchema.safeParse({ lines: [{ ...line, action: 'client.create' }], next: null })
        .success,
    ).toBe(false);
  });

  it('answers at most ten of one’s own acts and refuses an eleventh', () => {
    const line = { id: 'a', action: 'customer.save', at: 'z' };
    const lines = (count: number) => Array.from({ length: count }, () => line);
    expect(ownActsReplySchema.safeParse({ lines: lines(OWN_ACTS) }).success).toBe(true);
    expect(ownActsReplySchema.safeParse({ lines: lines(OWN_ACTS + 1) }).success).toBe(false);
    expect(ownActsReplySchema.safeParse({ lines: [], next: null }).success).toBe(false);
  });
});
