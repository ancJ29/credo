import { newId } from '@credo/bff/ids';
import { NO_FIELDS } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { ALL, app, CODE, emptySetup, fake, run, SECRET, unit } from './seed-support';
import { runSeed } from './seed';

describe('seed: the staff area', () => {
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
    expect(state.headers[0]['x-device-id']).toMatch(/^seed-/);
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
      employees: [{ ...DEMO_EMPLOYEES[0], id: newId(), code: 'EMP-0001' }],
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

  it('a company with a person of its own, numbered its own way, gets none of the kind’s people and it is said', async () => {
    const lan = DEMO_EMPLOYEES[0];
    const state = app({
      setup: { ...emptySetup(), numbering: { prefix: 'NV', digits: 3 } },
      version: 'v1',
      employees: [{ ...lan, id: newId(), code: 'NV001', name: ` ${lan.name.toUpperCase()} ` }],
    });
    const { status, out } = await run(state);
    expect(status).toBe(0);
    expect(out).toContain("people: the company keeps its own, so none of the kind's are added");
    expect(state.employees.map((p) => p.code)).toEqual(['NV001']);
    expect(state.calls).not.toContain('POST /api/employees');
  });

  it('a company with one person of its own still gets the kind’s departments and positions, and --check says the same of its people', async () => {
    const own = { ...DEMO_EMPLOYEES[0], id: newId(), code: 'REAL-1', name: 'A real person' };
    const state = app({ employees: [own] });
    const checked = await run(state, {}, ['--areas', 'staff', '--check']);
    expect(checked.out).toContain(
      "people: the company keeps its own, so none of the kind's are added",
    );
    expect(checked.out.some((line) => line.startsWith('would add ') && line.includes('NV'))).toBe(
      false,
    );
    expect(state.setup.departments).toEqual([]);
    const { out } = await run(state);
    expect(out.some((line) => line.startsWith('setup: added the department'))).toBe(true);
    expect(out).toContain("people: the company keeps its own, so none of the kind's are added");
    expect(state.employees).toEqual([own]);
  });

  it('a wrong password is a refusal with its status, and nothing is added', async () => {
    const state = app();
    const { status, out, err } = await run(state, { password: 'wrong-Pass-1!' });
    expect(status).toBe(1);
    expect(out).toEqual([]);
    expect(err).toEqual([
      expect.stringMatching(
        /^POST \/api\/auth\/sign-in was refused with 401: Unauthorized \(check the company's code and the root's password/,
      ),
    ]);
    expect(err[0]).toContain('code-and-password method on');
    expect(state.calls).toEqual(['POST /api/auth/sign-in']);
  });

  it('a sign-in refused for another reason than a wrong password carries no hint', async () => {
    const state = app({
      refuse: { 'POST /api/auth/sign-in': { status: 503, body: { error: 'Unavailable' } } },
    });
    const { status, err } = await run(state);
    expect(status).toBe(1);
    expect(err).toEqual(['POST /api/auth/sign-in was refused with 503: Unavailable']);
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
    for (const key of ['POST /api/auth/sign-in', 'GET /api/staff-setup', 'GET /api/copies/staff']) {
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
    const status = await runSeed(['--kind', 'demo', '--areas', 'staff'], {
      out: (l) => out.push(l),
      err: (l) => err.push(l),
      ask: (q) => Promise.resolve(q.includes('address') ? 'https://ridge.example.test' : CODE),
      askSecret: () => Promise.resolve(SECRET),
      pick: () => Promise.resolve([]),
      fetch: () => Promise.reject(new Error('offline')),
    });
    expect(status).toBe(1);
    expect(err).toEqual(['POST /api/auth/sign-in: the app could not be reached']);
  });

  it('uses the real fetch where none is given', async () => {
    const err: string[] = [];
    const status = await runSeed(['--kind', 'demo', '--areas', 'staff'], {
      out: () => undefined,
      err: (l) => err.push(l),
      ask: (q) => Promise.resolve(q.includes('address') ? 'http://127.0.0.1:9' : CODE),
      askSecret: () => Promise.resolve(SECRET),
      pick: () => Promise.resolve([]),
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
      runSeed(['--kind', 'demo', '--areas', 'staff'], {
        out: () => undefined,
        err: () => undefined,
        ask: () => Promise.reject(new Error('stdin closed')),
        askSecret: () => Promise.resolve(SECRET),
        pick: () => Promise.resolve([]),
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
    expect(failed.err).toEqual(["the root's session was not closed; it ends by itself"]);
    expect((await run(state)).err).toEqual([]);
  });

  it('Ctrl-C after the sign-in signs out before it ends, with 130 and no further call', async () => {
    const state = app();
    let heard = 0;
    const stopped = await run(state, {
      listen: (stop) => {
        heard += 1;
        stop();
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
    const stopped = await run(state, { listen: (stop) => stop() });
    expect(stopped.status).toBe(130);
    expect(stopped.err).toEqual([
      "the root's session was not closed; it ends by itself",
      'stopped',
    ]);
  });

  it('gives the prompt back when the run ends, done or stopped', async () => {
    let closed = 0;
    const close = () => (closed += 1);
    await run(app(), { close });
    await run(app(), { close, listen: (stop) => stop() });
    await run(app(), { close, password: 'wrong-Pass-1!' });
    expect(closed).toBe(3);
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
    expect(out).toContain(
      "left out: the kind's own fields of people (the company does not have them)",
    );
    expect(out).toContain("left out: personal items the company's switches turn off");
    expect(out).toContain("left out: the kind's per-person permissions");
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
      "left out: the kind's per-person permissions",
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
        fields: { ...NO_FIELDS, shortName: true, idCard: true, personalPhone: true },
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
