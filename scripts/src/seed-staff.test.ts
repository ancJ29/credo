import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  type Employee,
  scrambleJson,
  type StaffSetup,
  type StaffUnit,
  tunnelRequestSchema,
  unscrambleJson,
} from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_MORE_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { openPrompt, runSeedStaff, type Terminal } from './seed-staff';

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
  refuse: Record<string, { status: number; body: unknown; at?: number }>;
  /** The sealed calls as the app read them, and the plain ones it turned away. */
  calls: string[];
  headers: Record<string, string | undefined>[];
  bodies: string[];
  plain: string[];
  count: Record<string, number>;
  outer?: 'door' | 'garbled';
  staleAfterRead?: boolean;
  archiveFails?: boolean;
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
  plain: [],
  count: {},
  ...over,
});

const unit = ({ name, permissions, extra, colourSlot = 1 }: StaffUnit) => ({
  id: randomUUID(),
  name,
  colourSlot,
  permissions,
  extra,
});

type Body = {
  password?: string;
  code: string;
  name: string;
  extra: Record<string, unknown>;
  departmentId: string | null;
  positionId: string | null;
  setup: StaffSetup;
  version?: string;
};
type Reply = { status: number; text: string };

/** A fake of the company's app, as a deployed one is: it takes only sealed calls and answers 406 to a plain one. */
function fake(state: App): typeof fetch {
  const json = (status: number, body: unknown): Reply => ({ status, text: JSON.stringify(body) });
  return (async (input: string, init: { method: string; body: Uint8Array }) => {
    if (new URL(input).pathname !== '/api/request') {
      state.plain.push(input);
      return new Response('{"error":"Not acceptable"}', { status: 406 });
    }
    if (state.outer === 'door') return new Response('{"error":"Forbidden"}', { status: 403 });
    if (state.outer === 'garbled') return new Response('not sealed', { status: 200 });
    const call = tunnelRequestSchema.parse(await unscrambleJson(init.body));
    const key = `${call.method} ${call.path}`;
    state.calls.push(key);
    state.headers.push(call.headers);
    state.bodies.push(call.body === undefined ? '' : JSON.stringify(call.body));
    state.count[key] = (state.count[key] ?? 0) + 1;
    const reply = answer(state, key, call.path, (call.body ?? {}) as Body);
    const sealed = { status: reply.status, type: 'application/json', text: reply.text };
    return new Response(Buffer.from(await scrambleJson(sealed, new Uint8Array(16))), {
      status: 200,
    });
  }) as unknown as typeof fetch;

  function answer(state: App, key: string, path: string, body: Body): Reply {
    const refused = state.refuse[key];
    if (refused && (refused.at === undefined || refused.at === state.count[key])) {
      return refused.body === 'text'
        ? { status: refused.status, text: '<html>' }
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
    if (key === 'POST /api/auth/sign-out') return json(200, {});
    if (key === 'GET /api/staff-setup') {
      const served = json(200, { setup: state.setup, version: state.version });
      // somebody else saves the setup between this read and the save
      if (state.staleAfterRead) state.version = 'newer';
      return served;
    }
    if (key === 'PUT /api/staff-setup') {
      if (body.version !== state.version) return json(409, { error: 'Conflict' });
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
      if (state.archiveFails) return json(500, { error: 'Server error' });
      const found = state.employees.find((p) => path.includes(p.id))!;
      found.archived = true;
      return json(200, {});
    }
    return json(404, { error: 'no such route' });
  }
}

type Typed = {
  address?: string;
  code?: string;
  password?: string;
  signedIn?: () => void;
  interrupt?: AbortSignal;
};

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
    signedIn: typed.signedIn,
    interrupt: typed.interrupt,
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

  it('a refused add midway says how many were added, and still signs out', async () => {
    const state = app({
      refuse: { 'POST /api/employees': { status: 403, body: { error: 'Forbidden' }, at: 3 } },
    });
    const { status, out, err } = await run(state);
    expect(status).toBe(1);
    expect(err).toEqual([
      'POST /api/employees was refused with 403: Forbidden',
      'stopped after adding 2 people',
    ]);
    expect(out.filter((l) => l.startsWith('added '))).toHaveLength(2);
    expect(state.calls.at(-1)).toBe('POST /api/auth/sign-out');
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

  it('seals every call, so a deployed app that turns plain calls away is read', async () => {
    const state = app();
    expect((await run(state)).status).toBe(0);
    expect(state.plain).toEqual([]);
    expect(state.calls[0]).toBe('POST /api/auth/sign-in');
  });

  it('a plain call is what the fake turns away with 406', async () => {
    const turned = await fake(app())('https://ridge.example.test/api/auth/sign-in', {
      method: 'POST',
    });
    expect(turned.status).toBe(406);
  });

  it('a setup saved by somebody else meanwhile is a 409 and a stop, with the sign-out', async () => {
    const state = app({ staleAfterRead: true });
    const { status, err } = await run(state);
    expect(status).toBe(1);
    expect(err).toEqual(['PUT /api/staff-setup was refused with 409: Conflict']);
    expect(state.employees).toEqual([]);
    expect(state.calls.at(-1)).toBe('POST /api/auth/sign-out');
  });

  it('a code taken by a person who left is read as already there, and the run goes on', async () => {
    const state = app({
      refuse: { 'POST /api/employees': { status: 409, body: { error: 'Taken' }, at: 2 } },
    });
    const { status, out, err } = await run(state);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(out).toContain(`${ALL[1].code} is already there (its code is taken); left as it is`);
    expect(out.at(-1)).toBe(`people: ${ALL.length - 1} added, 1 already there`);
    expect(state.employees).toHaveLength(ALL.length - 1);
  });

  it('signs out at the end, and a sign-out that fails changes nothing', async () => {
    const state = app();
    await run(state);
    expect(state.calls.at(-1)).toBe('POST /api/auth/sign-out');
    expect(state.headers.at(-1)!['x-auth-id']).toBe('auth-1');
    const failing = app({ refuse: { 'POST /api/auth/sign-out': { status: 500, body: 'text' } } });
    const failed = await run(failing);
    expect(failed.status).toBe(0);
    expect(failed.err).toEqual(["the root's session was not closed; it ends by itself in 7 days"]);
    expect((await run(state)).err).toEqual([]);
  });

  it('Ctrl-C after the sign-in signs out before it ends, with 130 and no further call', async () => {
    const state = app();
    const interrupt = new AbortController();
    let heard = 0;
    const stopped = await run(state, {
      interrupt: interrupt.signal,
      signedIn: () => {
        heard += 1;
        interrupt.abort();
      },
    });
    expect(heard).toBe(1);
    expect(stopped.status).toBe(130);
    expect(stopped.err).toEqual(['stopped']);
    expect(state.calls.at(-2)).toBe('POST /api/auth/sign-in');
    expect(state.calls.at(-1)).toBe('POST /api/auth/sign-out');
    expect(state.calls).toHaveLength(2);
  });

  it('a Ctrl-C whose sign-out fails says so in one line, after the stop is read', async () => {
    const state = app({ refuse: { 'POST /api/auth/sign-out': { status: 500, body: 'text' } } });
    const interrupt = new AbortController();
    const stopped = await run(state, {
      interrupt: interrupt.signal,
      signedIn: () => interrupt.abort(),
    });
    expect(stopped.status).toBe(130);
    expect(stopped.err).toEqual([
      "the root's session was not closed; it ends by itself in 7 days",
      'stopped',
    ]);
  });

  it('a failed sign-in is never signed out', async () => {
    const state = app();
    await run(state, { password: 'wrong-Pass-1!' });
    expect(state.calls).not.toContain('POST /api/auth/sign-out');
  });

  it('a failed lock names the person, and the stop says what was added', async () => {
    const locked = ALL.find((p) => p.archived)!;
    const state = app({ archiveFails: true });
    const { status, err } = await run(state);
    expect(status).toBe(1);
    expect(err[0]).toContain(`${locked.code} ${locked.name} was added but not locked`);
    expect(err[0]).toContain('lock it from its page');
    expect(err[1]).toMatch(/^stopped after adding \d+ people$/);
  });

  it('an outer refusal (the door) and an answer that does not open are named, never crashes', async () => {
    const door = app({ outer: 'door' });
    expect((await run(door)).err).toEqual([
      'POST /api/auth/sign-in was refused with 403: Forbidden',
    ]);
    const garbled = app({ outer: 'garbled' });
    expect((await run(garbled)).err).toEqual([
      "POST /api/auth/sign-in: the app's answer did not open",
    ]);
  });

  it('sends a company only the fields it has, and says what it left out', async () => {
    const state = app();
    const { out } = await run(state);
    expect(out).toContain("left out: the demo's own fields (the company does not have them)");
    expect(out).toContain("left out: personal items the company's switches turn off");
    expect(out).toContain("left out: the demo's per-person permissions");
    const sent = state.bodies.filter((b) => b.includes('"code":"EMP-'));
    expect(sent).toHaveLength(ALL.length);
    for (const body of sent) {
      expect(body).not.toContain('contract');
      expect(body).not.toContain('personal');
      expect(body).not.toContain('shortName');
    }
    expect(sent[0]).toContain('"phone"');
    expect(sent[0]).toContain('"note"');
  });

  it("a company with the demo's fields and switches gets them, and only the permissions are left out", async () => {
    const state = app({
      setup: {
        departments: DEMO_STAFF_SETUP.departments.map(unit),
        positions: DEMO_STAFF_SETUP.positions.map(unit),
        fields: DEMO_STAFF_SETUP.fields,
        customFields: DEMO_STAFF_SETUP.customFields,
        extra: {},
      },
      version: 'v1',
    });
    const { out } = await run(state);
    expect(out.filter((l) => l.startsWith('left out:'))).toEqual([
      "left out: the demo's per-person permissions",
    ]);
    const five = state.bodies.find((b) => b.includes('"code":"EMP-0005"'))!;
    expect(five).toContain('"contract":"permanent"');
    expect(five).toContain('"address"');
    expect(five).toContain('"shortName"');
  });

  it('keeps the short name and some personal items where only some switches are on', async () => {
    const state = app({
      setup: {
        ...emptySetup(),
        fields: { shortName: true, idCard: true, personalPhone: true, avatar: false },
      },
      version: 'v1',
    });
    const { out } = await run(state);
    expect(out).toContain("left out: personal items the company's switches turn off");
    const one = state.bodies.find((b) => b.includes('"code":"EMP-0001"'))!;
    expect(one).toContain('"idCard"');
    expect(one).not.toContain('"address"');
    expect(one).toContain('"shortName":"Lan"');
    const four = state.bodies.find((b) => b.includes('"code":"EMP-0004"'))!;
    expect(four).toContain('"personalPhone"');
  });
});

/** A terminal of keys typed by the test: raw mode noted, what is written kept. */
function terminal() {
  const input = Object.assign(new EventEmitter(), {
    raw: [] as boolean[],
    paused: false,
    setRawMode(mode: boolean) {
      this.raw.push(mode);
    },
    resume() {
      this.paused = false;
    },
    pause() {
      this.paused = true;
    },
  });
  const written: string[] = [];
  const output = { write: (text: string) => written.push(text) };
  const prompt = openPrompt({ input, output } as unknown as Terminal);
  const type = (text: string) => input.emit('data', Buffer.from(text));
  return { input, written, prompt, type, shown: () => written.join('') };
}

describe('the prompt', () => {
  it('asks the three questions in one session, echoing the open ones and never the secret', async () => {
    const t = terminal();
    const first = t.prompt.ask('Address?');
    t.type('https://x');
    t.type('\r');
    expect(await first).toBe('https://x');
    const second = t.prompt.ask('Code?');
    t.type('acme\n');
    expect(await second).toBe('acme');
    const third = t.prompt.askSecret('Password?');
    t.type(SECRET);
    t.type('\r');
    expect(await third).toBe(SECRET);
    expect(t.shown()).toContain('Address? https://x');
    expect(t.shown()).toContain('Code? acme');
    expect(t.shown()).toContain('Password? ');
    expect(t.shown()).not.toContain(SECRET.slice(0, 4));
    expect(t.input.raw).toEqual([true, false, true, false, true, false]);
    t.prompt.close();
    expect(t.input.paused).toBe(true);
    expect(t.input.raw.at(-1)).toBe(false);
  });

  it('shows no later line of a pasted block, and a key before a question is ignored', async () => {
    const t = terminal();
    t.type('early');
    const first = t.prompt.ask('One?');
    t.type('a\nSECONDLINE\nTHIRDLINE');
    expect(await first).toBe('a');
    const second = t.prompt.askSecret('Two?');
    t.type('pw1\rHIDDENPW2\r');
    expect(await second).toBe('pw1');
    expect(t.shown()).not.toContain('SECONDLINE');
    expect(t.shown()).not.toContain('THIRDLINE');
    expect(t.shown()).not.toContain('HIDDENPW2');
    expect(t.shown()).not.toContain('early');
  });

  it('Backspace takes back what was typed and never the question', async () => {
    const t = terminal();
    const answer = t.prompt.ask('Q?');
    t.type('\x7f\b');
    expect(t.shown()).not.toContain('\b \b');
    t.type('abé\x7f');
    t.type('\x1b[A\x1b[3~\x01c\r');
    expect(await answer).toBe('abc');
    expect(t.shown().split('\b \b')).toHaveLength(2);
    const secret = t.prompt.askSecret('S?');
    t.type('xy\x7f\r');
    expect(await secret).toBe('x');
    expect(t.shown().split('\b \b')).toHaveLength(2);
  });

  it('Ctrl-C and Ctrl-D end the question as stopped, and so does the end of the input', async () => {
    for (const key of ['\x03', '\x04']) {
      const t = terminal();
      const answer = t.prompt.askSecret('S?');
      t.type(`ab${key}`);
      await expect(answer).rejects.toMatchObject({ message: 'stopped', status: 130 });
      expect(t.input.raw).toEqual([true, false]);
    }
    const t = terminal();
    const open = t.prompt.ask('Q?');
    t.input.emit('end');
    await expect(open).rejects.toMatchObject({ status: 130 });
    await expect(t.prompt.ask('Again?')).rejects.toMatchObject({ status: 130 });
    const idle = terminal();
    idle.input.emit('end');
  });

  it('works on an input that has no raw mode', async () => {
    const input = Object.assign(new EventEmitter(), {
      resume: () => undefined,
      pause: () => undefined,
    });
    const prompt = openPrompt({ input, output: { write: () => undefined } } as unknown as Terminal);
    const answer = prompt.ask('Q?');
    input.emit('data', 'typed\n');
    expect(await answer).toBe('typed');
    prompt.close();
  });

  it('a stop at a prompt is one line, "stopped", and exit 130, with no call made', async () => {
    const t = terminal();
    const state = app();
    const out: string[] = [];
    const err: string[] = [];
    const running = runSeedStaff([], {
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      ask: t.prompt.ask,
      askSecret: t.prompt.askSecret,
      fetch: fake(state),
    });
    t.type('\x03');
    expect(await running).toBe(130);
    expect(err).toEqual(['stopped']);
    expect(out).toEqual([]);
    expect(state.calls).toEqual([]);
  });
});
