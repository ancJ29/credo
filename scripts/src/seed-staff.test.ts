import { randomUUID } from 'node:crypto';
import { type Employee, type StaffSetup, type StaffUnit } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_MORE_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { runSeedStaff } from './seed-staff';

/** The one secret every test types; no line the command prints may hold it. */
/** Every demo person, as the command adds them. */
const ALL = [...DEMO_EMPLOYEES, ...DEMO_MORE_EMPLOYEES];
const SECRET = 'Pa55word!notreal-for-test';
const CODE = 'acme-test';

type App = {
  setup: StaffSetup;
  version: string;
  employees: Employee[];
  /** The call count that answers with a refusal, by `METHOD path`, and with what. */
  refuse: Record<string, { status: number; body: unknown }>;
  calls: string[];
  headers: Record<string, string>[];
  bodies: string[];
};

const emptySetup = (): StaffSetup => ({ departments: [], positions: [], extra: {} });
const app = (over: Partial<App> = {}): App => ({
  setup: emptySetup(),
  version: '',
  employees: [],
  refuse: {},
  calls: [],
  headers: [],
  bodies: [],
  ...over,
});

const unit = ({ name, permissions, extra }: StaffUnit): StaffUnit => ({
  id: randomUUID(),
  name,
  permissions,
  extra,
});

type Init = { method: string; headers: Record<string, string>; body?: string };
type Body = {
  password?: string;
  code: string;
  name: string;
  extra: Record<string, unknown>;
  departmentId: string | null;
  positionId: string | null;
  setup: StaffSetup;
};

/** A fake of the company's app: the routes the command calls, over the state it is given. */
function fake(state: App): typeof fetch {
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  return ((input: string, init: Init): Promise<Response> => {
    const path = new URL(input).pathname;
    const key = `${init.method} ${path}`;
    state.calls.push(key);
    state.headers.push(init.headers);
    state.bodies.push(init.body ?? '');
    const body = (init.body ? JSON.parse(init.body) : {}) as Body;
    return Promise.resolve(answer(state, key, path, body));
  }) as unknown as typeof fetch;

  function answer(state: App, key: string, path: string, body: Body): Response {
    const refused = state.refuse[key];
    if (refused) {
      return refused.body === 'text'
        ? new Response('<html>', { status: refused.status })
        : json(refused.status, refused.body);
    }
    if (key === 'POST /api/auth/sign-in') {
      return body.password === SECRET
        ? json(200, {
            authId: 'auth-1',
            expiresAt: 1,
            user: { name: 'root', root: true, permissions: {} },
          })
        : json(401, { error: 'Unauthorized' });
    }
    if (key === 'GET /api/staff-setup')
      return json(200, { setup: state.setup, version: state.version });
    if (key === 'PUT /api/staff-setup') {
      const sent = body.setup;
      const withIds = (units: StaffUnit[]) =>
        units.map((u) => ({ ...u, id: u.id ?? randomUUID(), colourSlot: 1 }));
      state.setup = {
        ...sent,
        departments: withIds(sent.departments),
        positions: withIds(sent.positions),
      };
      state.version = 'v2';
      return json(200, { setup: state.setup, version: state.version });
    }
    if (key === 'GET /api/employees') return json(200, { employees: state.employees });
    if (key === 'POST /api/employees') {
      const link = (units: StaffUnit[], id: string | null) => {
        const found = units.find((u) => u.id === id);
        return found ? { id: found.id, name: found.name } : null;
      };
      const person: Employee = {
        id: randomUUID(),
        code: body.code,
        name: body.name,
        department: link(state.setup.departments, body.departmentId),
        position: link(state.setup.positions, body.positionId),
        permissions: {},
        archived: false,
        extra: body.extra,
      };
      state.employees.push(person);
      return json(201, {
        employee: { employee: person, version: 'e1', signIn: { name: body.code, ready: true } },
        password: 'FirstPass1!',
      });
    }
    if (path.endsWith('/archive')) {
      const found = state.employees.find((p) => path.includes(p.id))!;
      found.archived = true;
      return json(200, {});
    }
    return json(404, { error: 'no such route' });
  }
}

type Typed = { address?: string; code?: string; password?: string };

async function run(state: App, typed: Typed = {}, argv: string[] = []) {
  const out: string[] = [];
  const err: string[] = [];
  const asked: string[] = [];
  const status = await runSeedStaff(argv, {
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    ask: (question) => {
      asked.push(question);
      return Promise.resolve(
        question.includes('address')
          ? (typed.address ?? 'https://ridge.example.test')
          : (typed.code ?? ` ${CODE.toUpperCase()} `),
      );
    },
    askSecret: () => Promise.resolve(typed.password ?? SECRET),
    fetch: fake(state),
  });
  // the password is in no line the command prints, and in no prompt
  for (const line of [...out, ...err, ...asked]) expect(line).not.toContain(SECRET);
  return { status, out, err, asked };
}

describe('seed-staff', () => {
  it('fills a fresh company with the demo staff, the units first', async () => {
    const state = app();
    const { status, out, err } = await run(state);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(out[0]).toBe(`signed in as the root of ${CODE}`);
    expect(out).toContain('setup: added the department Kho');
    expect(out).toContain('setup: added the position Quản lý');
    expect(state.setup.departments.map((u) => u.name)).toEqual(
      DEMO_STAFF_SETUP.departments.map((u) => u.name),
    );
    expect(ALL).toHaveLength(38);
    expect(state.employees.map((p) => p.code)).toEqual(ALL.map((p) => p.code));
    expect(out).toContain(`added ${DEMO_EMPLOYEES[0].code} ${DEMO_EMPLOYEES[0].name}`);
    expect(out.at(-1)).toBe(`people: ${ALL.length} added, 0 already there`);
    // the locked person is locked after the add
    const locked = ALL.find((p) => p.archived)!;
    expect(out).toContain(`locked ${locked.code}`);
    expect(state.employees.find((p) => p.code === locked.code)!.archived).toBe(true);
    // a person sits in the company's own department
    const first = state.employees[0];
    expect(first.department?.name).toBe(DEMO_EMPLOYEES[0].department?.name);
    // the calls name the company and carry a device, and the handle once signed in
    expect(state.headers[0]).toMatchObject({ 'x-client-code': CODE });
    expect(state.headers[0]['x-device-id']).toMatch(/^seed-staff-/);
    expect(state.headers[0]['x-auth-id']).toBeUndefined();
    expect(state.headers[1]['x-auth-id']).toBe('auth-1');
  });

  it('a second run adds nothing and says so', async () => {
    const state = app();
    await run(state);
    const before = state.calls.length;
    const { status, out } = await run(state);
    expect(status).toBe(0);
    expect(out).toContain('setup: nothing to add');
    expect(out.at(-1)).toBe(`nothing to add: all ${ALL.length} people are there`);
    expect(
      state.calls
        .slice(before)
        .filter((c) => c.startsWith('PUT') || c.startsWith('POST /api/employees')),
    ).toEqual([]);
  });

  it('adds only what a company with some of the staff lacks, keeping what it holds', async () => {
    const kho = unit(DEMO_STAFF_SETUP.departments[0]);
    const own = unit({ ...DEMO_STAFF_SETUP.positions[0], name: 'Giám đốc' });
    const state = app({
      setup: {
        departments: [{ ...kho, name: ' Kho ' }],
        positions: [own],
        numbering: { prefix: 'EMP-', digits: 4 },
        extra: {},
      },
      version: 'v1',
      employees: [{ ...DEMO_EMPLOYEES[0], id: randomUUID(), code: 'EMP-0001' }],
    });
    const { status, out } = await run(state);
    expect(status).toBe(0);
    expect(out).not.toContain('setup: added the department Kho');
    expect(out).toContain('setup: added the department Văn phòng');
    expect(state.setup.positions.map((u) => u.name)).toContain('Giám đốc');
    expect(state.setup.departments[0].id).toBe(kho.id);
    expect(state.setup.numbering).toEqual({ prefix: 'EMP-', digits: 4 });
    expect(out.at(-1)).toBe(`people: ${ALL.length - 1} added, 1 already there`);
    expect(state.employees.filter((p) => p.code === 'EMP-0001')).toHaveLength(1);
  });

  it('adds only people when the company holds every unit', async () => {
    const state = app({
      setup: {
        departments: DEMO_STAFF_SETUP.departments.map(unit),
        positions: DEMO_STAFF_SETUP.positions.map(unit),
        extra: {},
      },
      version: 'v1',
    });
    const { out } = await run(state);
    expect(out).toContain('setup: nothing to add');
    expect(state.calls).not.toContain('PUT /api/staff-setup');
    expect(out.at(-1)).toBe(`people: ${ALL.length} added, 0 already there`);
  });

  it('a company with its own numbering holds a person by name as well', async () => {
    const lan = DEMO_EMPLOYEES[0];
    const state = app({
      setup: { ...emptySetup(), numbering: { prefix: 'NV', digits: 3 } },
      version: 'v1',
      employees: [{ ...lan, id: randomUUID(), code: 'NV001', name: ` ${lan.name.toUpperCase()} ` }],
    });
    const { out } = await run(state);
    expect(out.at(-1)).toBe(`people: ${ALL.length - 1} added, 1 already there`);
    expect(state.employees.map((p) => p.code)).not.toContain(lan.code);
  });

  it('a wrong password is a refusal with its status, and nothing is added', async () => {
    const state = app();
    const { status, out, err } = await run(state, { password: 'wrong-Pass-1!' });
    expect(status).toBe(1);
    expect(out).toEqual([]);
    expect(err).toEqual(['POST /api/auth/sign-in was refused with 401: Unauthorized']);
    expect(state.calls).toEqual(['POST /api/auth/sign-in']);
  });

  it('a refused add midway says how many were added', async () => {
    const state = app();
    const original = fake(state);
    let adds = 0;
    const out: string[] = [];
    const err: string[] = [];
    const status = await runSeedStaff([], {
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      ask: (q) => Promise.resolve(q.includes('address') ? 'https://ridge.example.test' : CODE),
      askSecret: () => Promise.resolve(SECRET),
      fetch: ((input: string, init: Init) =>
        init.method === 'POST' && input.endsWith('/api/employees') && ++adds === 3
          ? Promise.resolve(new Response(JSON.stringify({ error: 'Conflict' }), { status: 409 }))
          : (original as unknown as (i: string, n: Init) => Promise<Response>)(
              input,
              init,
            )) as unknown as typeof fetch,
    });
    expect(status).toBe(1);
    expect(err).toEqual([
      'POST /api/employees was refused with 409: Conflict',
      'stopped after adding 2 people',
    ]);
    expect(out.filter((l) => l.startsWith('added '))).toHaveLength(2);
  });

  it('a refusal with no message in its body still names its status', async () => {
    const state = app({ refuse: { 'GET /api/staff-setup': { status: 403, body: 'text' } } });
    const { status, err } = await run(state);
    expect(status).toBe(1);
    expect(err).toEqual(['GET /api/staff-setup was refused with 403']);
  });

  it('an answer that cannot be read is a refusal, never a crash', async () => {
    for (const key of ['POST /api/auth/sign-in', 'GET /api/staff-setup', 'GET /api/employees']) {
      const state = app({ refuse: { [key]: { status: 200, body: { nothing: true } } } });
      const { status, err } = await run(state);
      expect(status).toBe(1);
      expect(err[0]).toContain('could not be read');
    }
    const saved = app({ refuse: { 'PUT /api/staff-setup': { status: 200, body: [] } } });
    expect((await run(saved)).err[0]).toContain('the saved staff setup could not be read');
    const added = app({
      setup: {
        departments: DEMO_STAFF_SETUP.departments.map(unit),
        positions: DEMO_STAFF_SETUP.positions.map(unit),
        extra: {},
      },
      version: 'v1',
      refuse: { 'POST /api/employees': { status: 201, body: {} } },
    });
    expect((await run(added)).err[0]).toContain('the add of EMP-0001 could not be read');
  });

  it('an app that cannot be reached is a refusal', async () => {
    const out: string[] = [];
    const err: string[] = [];
    const status = await runSeedStaff([], {
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      ask: (q) => Promise.resolve(q.includes('address') ? 'https://ridge.example.test' : CODE),
      askSecret: () => Promise.resolve(SECRET),
      fetch: () => Promise.reject(new Error('offline')),
    });
    expect(status).toBe(1);
    expect(err).toEqual(['POST /api/auth/sign-in: the app could not be reached']);
  });

  it('uses the real fetch where none is given', async () => {
    const err: string[] = [];
    const status = await runSeedStaff([], {
      out: () => undefined,
      err: (l) => err.push(l),
      ask: (q) => Promise.resolve(q.includes('address') ? 'http://127.0.0.1:9' : CODE),
      askSecret: () => Promise.resolve(SECRET),
    });
    expect(status).toBe(1);
    expect(err).toEqual(['POST /api/auth/sign-in: the app could not be reached']);
  });

  it('refuses a bad answer to a prompt with 2 before any call', async () => {
    for (const address of [
      'ridge.example.test',
      'http://ridge.example.test',
      'https://ridge.example.test/app',
      'https://ridge.example.test/?a=1',
      'ftp://localhost',
    ]) {
      const state = app();
      const { status, err } = await run(state, { address });
      expect(status).toBe(2);
      expect(err[0]).toContain('the address must be https://');
      expect(state.calls).toEqual([]);
    }
    for (const code of ['', 'a', 'Bad Code!']) {
      const state = app();
      const { status, err } = await run(state, { code });
      expect(status).toBe(2);
      expect(err).toEqual(['that is not a company code']);
      expect(state.calls).toEqual([]);
    }
    const state = app();
    const { status, err } = await run(state, { password: '' });
    expect(status).toBe(2);
    expect(err).toEqual(['no password was typed']);
    expect(state.calls).toEqual([]);
  });

  it('accepts http only for a local test', async () => {
    for (const address of ['http://localhost:5173', 'http://127.0.0.1:3000/']) {
      const state = app();
      expect((await run(state, { address })).status).toBe(0);
    }
  });

  it('takes no argument', async () => {
    const state = app();
    const { status, err, asked } = await run(state, {}, ['--password']);
    expect(status).toBe(2);
    expect(err[0]).toContain('usage: pnpm seed-staff');
    expect(asked).toEqual([]);
  });

  it('never sends the password anywhere but the sign-in body', async () => {
    const state = app();
    await run(state);
    const holding = state.bodies
      .map((b, i) => (b.includes(SECRET) ? state.calls[i] : null))
      .filter(Boolean);
    expect(holding).toEqual(['POST /api/auth/sign-in']);
    for (const headers of state.headers) {
      expect(JSON.stringify(headers)).not.toContain(SECRET);
    }
  });

  it('rethrows what is not its own', async () => {
    await expect(
      runSeedStaff([], {
        out: () => undefined,
        err: () => undefined,
        ask: () => Promise.reject(new Error('stdin closed')),
        askSecret: () => Promise.resolve(SECRET),
      }),
    ).rejects.toThrow('stdin closed');
  });
});
