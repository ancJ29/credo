import { describe, expect, it } from 'vitest';
import {
  ActivityError,
  ACTIONS,
  AUDIT_READ_TIMEOUT_MS,
  AUDIT_TIMEOUT_MS,
  createActivityClient,
  entryLine,
  HISTORY_PAGE,
  PERSON_ACTIONS,
  personHistoryReplySchema,
  personLineOf,
  readEntriesByTarget,
  type ReadEntry,
} from './activity';
import type { StaffSetup } from './staff';

describe('the actions of a removed passkey', () => {
  it('11: one’s own removal and the root’s removal of all each read in words', () => {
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
    id: '3f1c1d4e-5b6a-4c7d-8e9f-0a1b2c3d4e5f',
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
    id: '3f1c1d4e-5b6a-4c7d-8e9f-0a1b2c3d4e5f',
    code: 'EMP-1',
    name: 'Mai',
    department: { id: '11111111-1111-4111-8111-111111111111', name: 'Kho' },
    position: { id: '22222222-2222-4222-8222-222222222222', name: 'Trưởng' },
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
    setup: setup({ fields: { personalPhone: false, avatar: true } }),
    root: true,
    sees: true,
  };

  it('names the acts done to a person and no other', () => {
    expect(PERSON_ACTIONS).toHaveLength(13);
    for (const action of PERSON_ACTIONS) {
      expect(personLineOf(entry(action, { by: 'Lan', before: null, after: null }), viewer)).toEqual(
        { id: 'e1', action, by: 'Lan', at: '2026-11-28T10:00:00.000Z' },
      );
    }
    expect(personLineOf(entry('customer.save', { by: 'Lan' }), viewer)).toBeNull();
    expect(personLineOf(entry('staff.setup', { by: 'Lan' }), viewer)).toBeNull();
  });

  it('names no act on an item the company switched off, and the QR and passkey acts to the root alone', () => {
    const act = (name: string, who: { setup: StaffSetup; root: boolean; sees: boolean }) =>
      personLineOf(entry(name, { by: 'Lan', before: null, after: null }), who);
    const kept = ['employee.photo', 'employee.email', 'employee.qr', 'employee.passkey'] as const;
    const off = { personalPhone: false, avatar: false, email: false, qr: false, passkey: false };
    const on = { personalPhone: false, avatar: true, email: true, qr: true, passkey: true };
    for (const [name, item] of [
      ['employee.photo', 'avatar'],
      ['employee.email', 'email'],
      ['employee.qr', 'qr'],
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
      expect(seen === null).toBe(name === 'employee.qr' || name === 'employee.passkey');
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
        personalPhone: true,
        avatar: false,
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

  it('names a personal item only to who sees it, and an old record’s dates by where they are kept now', () => {
    const on = setup({
      fields: {
        personalPhone: false,
        avatar: false,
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
      personal: { idCard: '000123456789' },
      extra: { birthDate: '1990-01-01', address: 'x' },
    };
    const after = {
      ...person,
      shortName: 'Lan T',
      personal: {
        idCard: '000123456780',
        licence: { class: 'B2' },
        startDate: '2026-01-01',
        birthDate: '1990-01-01',
      },
      extra: { address: 'y' },
    };
    const names = (who: { sees: boolean; fields?: typeof on }) =>
      personLineOf(saved(before, after), {
        setup: who.fields ?? on,
        root: false,
        sees: who.sees,
      })?.changed;
    // who sees it: the short name, the items changed; the moved birth date is no change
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
      fields: { personalPhone: false, avatar: false, shortName: false, idCard: true },
    });
    expect(names({ sees: true, fields: off })).toEqual(['idCard']);
    // an old memo written before `personal` existed still reads, its dates moved without a change
    const moved = { ...before, personal: undefined, extra: { birthDate: '1990-01-01' } };
    const kept = { ...person, shortName: 'Lan', personal: { birthDate: '1990-01-01' }, extra: {} };
    expect(
      personLineOf(saved(moved, kept), { setup: on, root: false, sees: true })?.changed,
    ).toBeUndefined();
  });

  it('shows a save that changed nothing, and one whose records are in no known shape, as a save alone', () => {
    expect(personLineOf(saved(person, { ...person }), viewer)?.changed).toBeUndefined();
    const full = setup({
      fields: {
        personalPhone: true,
        avatar: false,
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
