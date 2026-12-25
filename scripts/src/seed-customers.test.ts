import { ALL_SHOWN, startingConfig, STARTING_SETTINGS } from '@credo/shared';
import { DEMO_CUSTOMER_FIELDS, DEMO_CUSTOMERS } from '@credo/shared/demo';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { ALL, app, run } from './seed-support';

const AREAS = ['--areas', 'customers'];
const STAFF_ROUTES = ['/api/staff-setup', '/api/employees', '/api/copies/staff'];

describe('seed: the customers area', () => {
  it('fills an empty company with the demo six, one at a time, after its own fields, and calls no staff route', async () => {
    const state = app();
    const { status, out, err } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    // the kind's own fields are added first, so every value of them is sent
    expect(state.customerFields).toEqual(DEMO_CUSTOMER_FIELDS);
    expect(state.customers.map((one) => [one.code, one.name, one.extra])).toEqual(
      DEMO_CUSTOMERS.map((one) => [one.code, one.name, one.extra]),
    );
    expect(out.filter((line) => line.startsWith('left out: '))).toEqual([]);
    expect(out).toContain('customers: added the own field Nhóm khách hàng');
    expect(out).toContain(`added ${DEMO_CUSTOMERS[0].code} ${DEMO_CUSTOMERS[0].name}`);
    expect(out.at(-1)).toBe(`customers: ${DEMO_CUSTOMERS.length} added, 0 already there`);
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/config',
      'GET /api/customer-setup',
      'PUT /api/customer-setup',
      'GET /api/copies/customers',
      ...DEMO_CUSTOMERS.map(() => 'POST /api/customers'),
      'POST /api/auth/sign-out',
    ]);
    for (const route of STAFF_ROUTES) {
      expect(state.calls.filter((call) => call.includes(route))).toEqual([]);
    }
    // each add is the code, the name and the extra, as a clerk's add sends them
    expect(JSON.parse(state.bodies[5])).toEqual({
      code: 'KH-001',
      name: DEMO_CUSTOMERS[0].name,
      extra: DEMO_CUSTOMERS[0].extra,
    });
  });

  it('adds only the own fields the company lacks, by key, and never changes one it holds', async () => {
    const own = { ...DEMO_CUSTOMER_FIELDS[0], label: { vi: 'Nhóm của tôi', en: 'Mine' } };
    const state = app({ customerFields: [own], fieldVersions: { customers: 'V1', products: '' } });
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(state.customerFields).toEqual([own, DEMO_CUSTOMER_FIELDS[1]]);
    expect(out).toContain('customers: added the own field Mã số thuế');
    expect(out).not.toContain('customers: added the own field Nhóm khách hàng');

    const both = app({ customerFields: DEMO_CUSTOMER_FIELDS });
    const full = await run(both, {}, AREAS);
    expect(both.calls).not.toContain('PUT /api/customer-setup');
    expect(both.customers.map((one) => one.extra)).toEqual(DEMO_CUSTOMERS.map((one) => one.extra));
    expect(full.out.some((line) => line.startsWith('left out: '))).toBe(false);
  });

  it('a company whose customers group credo hides gets the customers without the kind’s own fields, and it is said once', async () => {
    const state = app({
      customerFields: [DEMO_CUSTOMER_FIELDS[0]],
      fieldVersions: { customers: 'V1', products: '' },
      refuse: { 'PUT /api/customer-setup': { status: 403, body: { error: 'Forbidden' } } },
    });
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(state.customers.map((one) => one.extra['group'])).toEqual(
      DEMO_CUSTOMERS.map((one) => one.extra['group']),
    );
    expect(state.customers.some((one) => 'taxId' in one.extra)).toBe(false);
    expect(out.filter((line) => line.startsWith('left out: '))).toEqual([
      "left out: the kind's own fields of customers (credo does not show the company this group)",
      "left out: the kind's own fields of customers (the company does not have them)",
    ]);
  });

  it('another refusal of the own fields stops the run, and the setup read is read', async () => {
    const refused = app({
      refuse: { 'PUT /api/customer-setup': { status: 500, body: { error: 'Server error' } } },
    });
    const stopped = await run(refused, {}, AREAS);
    expect(stopped.status).toBe(1);
    expect(stopped.err).toEqual(['PUT /api/customer-setup was refused with 500: Server error']);
    expect(refused.customers).toEqual([]);
    const unread = app({ refuse: { 'GET /api/customer-setup': { status: 200, body: {} } } });
    expect((await run(unread, {}, AREAS)).err).toEqual([
      "the app's answer for the customers’ own fields could not be read",
    ]);
    const unsaved = app({ refuse: { 'PUT /api/customer-setup': { status: 200, body: {} } } });
    expect((await run(unsaved, {}, AREAS)).err).toEqual([
      "the app's answer for the saved own fields of customers could not be read",
    ]);
  });

  it('a second run adds nothing and says so', async () => {
    const state = app();
    await run(state, {}, AREAS);
    const before = state.calls.length;
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(out.at(-1)).toBe(`nothing to add: all ${DEMO_CUSTOMERS.length} customers are there`);
    expect(state.calls.slice(before).filter((call) => call.startsWith('POST /api/c'))).toEqual([]);
    expect(state.customers).toHaveLength(DEMO_CUSTOMERS.length);
  });

  it('adds only what is missing, a customer held by its code alone whatever its name', async () => {
    const state = app({ customers: [{ ...DEMO_CUSTOMERS[1], name: 'Another name' }] });
    const { out } = await run(state, {}, AREAS);
    expect(out.at(-1)).toBe('customers: 5 added, 1 already there');
    expect(state.customers.filter((one) => one.code === 'KH-002')).toHaveLength(1);
    expect(state.customers[0].name).toBe('Another name');
  });

  it('a company with a customer of its own gets none of the kind’s, says so, and --check says the same; its own fields are still added', async () => {
    const own = { id: 'own-1', code: 'REAL-1', name: 'A real customer', extra: {} };
    const state = app({ customers: [own] });
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(out).toContain("customers: the company keeps its own, so none of the kind's are added");
    expect(out.some((line) => line.startsWith('added '))).toBe(false);
    expect(state.customers).toEqual([own]);
    expect(state.customerFields).toEqual(DEMO_CUSTOMER_FIELDS);
    const checked = await run(app({ customers: [own] }), {}, [...AREAS, '--check']);
    expect(checked.out).toContain(
      "customers: the company keeps its own, so none of the kind's are added",
    );
    expect(checked.out.some((line) => line.startsWith('would add '))).toBe(false);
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
    expect(out.filter((line) => line.startsWith('would set '))).toEqual([
      'would set the own field Nhóm khách hàng of customers',
      'would set the own field Mã số thuế of customers',
    ]);
    expect(out.at(-2)).toBe(`customers: ${DEMO_CUSTOMERS.length} would be added, 0 already there`);
    expect(out.at(-1)).toBe('check: nothing was added');
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/config',
      'GET /api/customer-setup',
      'GET /api/copies/customers',
      'POST /api/auth/sign-out',
    ]);
    expect(state.customers).toEqual([]);
    expect(state.customerFields).toEqual([]);
  });

  it('sends a customer’s map link beside its address, as a built-in key and never as one the company lacks', async () => {
    const cloth = DEMO_KINDS.find((kind) => kind.key === 'cloth')!;
    const first = cloth.customers.records[0];
    const before = first.extra;
    first.extra = { ...before, mapUrl: 'https://maps.google.com/?q=1' };
    try {
      const state = app();
      const { out } = await run(state, {}, ['--kind', 'cloth', ...AREAS]);
      expect(state.customers[0].extra['mapUrl']).toBe('https://maps.google.com/?q=1');
      expect(out.some((line) => line.startsWith('left out: '))).toBe(false);
    } finally {
      first.extra = before;
    }
  });
});

describe('seed: the sportswear shop’s customers', () => {
  it('fills a shop whose settings and products are there, the nhà xe in the address book, and a second run adds nothing', async () => {
    const sportswear = DEMO_KINDS.find((kind) => kind.key === 'sportswear')!;
    const state = app({ config: startingConfig('Acme', STARTING_SETTINGS), shown: ALL_SHOWN });
    const kind = ['--kind', 'sportswear'];
    await run(state, {}, [...kind, '--areas', 'settings,products']);
    const areas = [...kind, '--areas', 'staff,customers'];
    const { status, out, err } = await run(state, {}, areas);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(out.at(-1)).toBe('customers: 8 added, 0 already there');
    expect(out.filter((line) => line.startsWith('left out'))).toEqual([]);
    expect(state.customers.map(({ code, extra }) => [code, extra])).toEqual(
      sportswear.customers.records.map(({ code, extra }) => [code, extra]),
    );
    expect(state.customers.filter((one) => one.extra.addresses)).toHaveLength(4);

    const again = await run(state, {}, areas);
    expect(again.out.at(-1)).toBe('nothing to add: all 8 customers are there');
    expect(state.customers).toHaveLength(8);
    expect(state.products).toHaveLength(20);
    expect(state.employees).toHaveLength(5);
  });
});
