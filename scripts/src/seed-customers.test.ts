import { DEMO_CUSTOMERS } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { ALL, app, run } from './seed-support';

const AREAS = ['--areas', 'customers'];
const STAFF_ROUTES = ['/api/staff-setup', '/api/employees', '/api/copies/staff'];

describe('seed: the customers area', () => {
  it('fills an empty company with the demo six, one at a time, and calls no staff route', async () => {
    const state = app();
    const { status, out, err } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(DEMO_CUSTOMERS.map((one) => one.code)).toEqual([
      'KH-001',
      'KH-002',
      'KH-003',
      'KH-004',
      'KH-005',
      'KH-006',
    ]);
    expect(state.customers.map((one) => [one.code, one.name, one.extra])).toEqual(
      DEMO_CUSTOMERS.map((one) => [one.code, one.name, one.extra]),
    );
    expect(out).toContain(`added ${DEMO_CUSTOMERS[0].code} ${DEMO_CUSTOMERS[0].name}`);
    expect(out.at(-1)).toBe('customers: 6 added, 0 already there');
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/copies/customers',
      ...DEMO_CUSTOMERS.map(() => 'POST /api/customers'),
      'POST /api/auth/sign-out',
    ]);
    for (const route of STAFF_ROUTES) {
      expect(state.calls.filter((call) => call.includes(route))).toEqual([]);
    }
    // each add is the code, the name and the extra, as a clerk's add sends them
    expect(JSON.parse(state.bodies[2])).toEqual({
      code: 'KH-001',
      name: DEMO_CUSTOMERS[0].name,
      extra: DEMO_CUSTOMERS[0].extra,
    });
  });

  it('a second run adds nothing and says so', async () => {
    const state = app();
    await run(state, {}, AREAS);
    const before = state.calls.length;
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(out.at(-1)).toBe('nothing to add: all 6 customers are there');
    expect(state.calls.slice(before).filter((call) => call.startsWith('POST /api/c'))).toEqual([]);
    expect(state.customers).toHaveLength(6);
  });

  it('adds only what is missing, a customer held by its code alone whatever its name', async () => {
    const state = app({ customers: [{ ...DEMO_CUSTOMERS[1], name: 'Another name' }] });
    const { out } = await run(state, {}, AREAS);
    expect(out.at(-1)).toBe('customers: 5 added, 1 already there');
    expect(state.customers.filter((one) => one.code === 'KH-002')).toHaveLength(1);
    expect(state.customers[0].name).toBe('Another name');
  });

  it('a list with a customer that has no name is an answer that cannot be read', async () => {
    const { name: _name, ...nameless } = DEMO_CUSTOMERS[1];
    const state = app({ customers: [nameless as never] });
    const { status, err } = await run(state, {}, AREAS);
    expect(status).toBe(1);
    expect(err).toEqual(["the app's answer for the customer list could not be read"]);
    expect(state.calls).not.toContain('POST /api/customers');
  });

  it('a 409 on an add is read as already there, and the run goes on', async () => {
    const state = app({
      refuse: { 'POST /api/customers': { status: 409, body: { error: 'Conflict' }, at: 2 } },
    });
    const { status, out, err } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(out).toContain('KH-002 is already there (its code is taken); left as it is');
    expect(out.at(-1)).toBe('customers: 5 added, 1 already there');
  });

  it('a refusal midway, after the staff were added, says how many of each, and still signs out', async () => {
    const state = app({
      refuse: { 'POST /api/customers': { status: 403, body: { error: 'Forbidden' }, at: 3 } },
    });
    const { status, err } = await run(state, {}, ['--areas', 'staff,customers']);
    expect(status).toBe(1);
    expect(err).toEqual([
      'POST /api/customers was refused with 403: Forbidden',
      `stopped after adding ${ALL.length} people and 2 customers`,
    ]);
    expect(state.calls.at(-1)).toBe('POST /api/auth/sign-out');
  });

  it('a refusal at the first customer says nothing was added of them, only the people', async () => {
    const state = app({
      refuse: { 'POST /api/customers': { status: 403, body: { error: 'Forbidden' }, at: 1 } },
    });
    const { err } = await run(state, {}, ['--areas', 'staff,customers']);
    expect(err[1]).toBe(`stopped after adding ${ALL.length} people and 0 customers`);
    const alone = app({
      refuse: { 'POST /api/customers': { status: 403, body: { error: 'Forbidden' }, at: 1 } },
    });
    expect((await run(alone, {}, AREAS)).err).toEqual([
      'POST /api/customers was refused with 403: Forbidden',
    ]);
  });

  it('an answer that cannot be read is a refusal, never a crash', async () => {
    const list = app({
      refuse: { 'GET /api/copies/customers': { status: 200, body: { nothing: true } } },
    });
    expect((await run(list, {}, AREAS)).err).toEqual([
      "the app's answer for the customer list could not be read",
    ]);
    const added = app({ refuse: { 'POST /api/customers': { status: 201, body: {} } } });
    expect((await run(added, {}, AREAS)).err[0]).toContain('the add of KH-001 could not be read');
  });

  it('--check reads and says what it would add, and writes nothing', async () => {
    const state = app();
    const { status, out } = await run(state, {}, [...AREAS, '--check']);
    expect(status).toBe(0);
    expect(out.filter((line) => line.startsWith('would add '))).toEqual(
      DEMO_CUSTOMERS.map((one) => `would add ${one.code} ${one.name}`),
    );
    expect(out.at(-2)).toBe('customers: 6 would be added, 0 already there');
    expect(out.at(-1)).toBe('check: nothing was added');
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/copies/customers',
      'POST /api/auth/sign-out',
    ]);
    expect(state.customers).toEqual([]);
  });
});
