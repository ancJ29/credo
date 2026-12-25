import { DEMO_CUSTOMERS, DEMO_PRODUCTS, DEMO_STAFF_SETUP } from '@credo/shared/demo';
import { STARTING_SHOWN } from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { describe, expect, it } from 'vitest';
import { runSeed } from './seed';
import { Stop } from './seed-prompt';
import { ALL, app, CODE, run, unit } from './seed-support';

describe('seed: the arguments', () => {
  it('refuses each wrong argument with the one usage, asking and calling nothing', async () => {
    for (const argv of [
      ['--password'],
      ['staff'],
      ['--areas'],
      ['--areas', ''],
      ['--areas', 'staff,'],
      ['--areas', 'staff,orders'],
      ['--areas', 'toString'],
      ['--areas', 'constructor,staff'],
      ['--areas=staff'],
      ['--areas', 'staff', '--areas', 'customers'],
      ['--check', '--check'],
      ['--areas', 'staff', '--check', 'extra'],
      ['--kind'],
      ['--kind', ''],
      ['--kind', 'shop'],
      ['--kind', 'toString'],
      ['--kind', 'demo', '--kind', 'cloth'],
      ['--kind=cloth'],
    ]) {
      const state = app();
      let closed = 0;
      const { status, err, asked, shown, out } = await run(
        state,
        { close: () => (closed += 1) },
        argv,
      );
      expect(status).toBe(2);
      // the prompt listens on the terminal from the start: a usage error gives it back, or the command hangs
      expect(closed).toBe(1);
      expect(err).toEqual([
        "usage: pnpm seed [--kind demo|cloth|flowers|hardware|sportswear] [--areas settings,staff,customers,products,stock,flow] [--same-password] [--refresh] [--check] (without --kind or --areas it asks; --check adds nothing; --same-password, on http://localhost alone, gives each person added the root's password; --refresh, there too, brings what the company holds under the kind's names to the kind)",
      ]);
      expect(asked).toEqual([]);
      expect(shown).toEqual([]);
      expect(out).toEqual([]);
      expect(state.calls).toEqual([]);
    }
  });

  it('adds the areas in their own order, whatever order --areas names them', async () => {
    const state = app();
    const { status } = await run(state, {}, [
      '--areas',
      'flow,stock,products,customers,staff,settings',
      '--kind',
      'hardware',
    ]);
    expect(status).toBe(0);
    const at = (call: string) => state.calls.indexOf(call);
    expect(at('GET /api/config')).toBeLessThan(at('GET /api/staff-setup'));
    expect(at('GET /api/staff-setup')).toBeLessThan(at('GET /api/customer-setup'));
    expect(at('GET /api/customer-setup')).toBeLessThan(at('GET /api/copies/customers'));
    expect(at('GET /api/copies/customers')).toBeLessThan(at('GET /api/product-setup'));
    expect(at('GET /api/product-setup')).toBeLessThan(at('GET /api/copies/products'));
    expect(at('GET /api/copies/products')).toBeLessThan(at('GET /api/copies/stock'));
    expect(at('GET /api/copies/stock')).toBeLessThan(at('GET /api/flow-setup'));
    expect(at('PUT /api/flow-setup')).toBeGreaterThan(0);
  });

  it('asks nothing about the kind when --kind is given, and fills that kind', async () => {
    const state = app();
    const { status, asked } = await run(state, {}, ['--areas', 'products,customers,staff']);
    expect(status).toBe(0);
    expect(asked.filter((question) => question.includes('kind'))).toEqual([]);
    expect(state.products).toHaveLength(DEMO_PRODUCTS.length);
    expect(state.products).toHaveLength(DEMO_PRODUCTS.length);
    expect(state.employees).toHaveLength(ALL.length);
    expect(state.customers).toHaveLength(DEMO_CUSTOMERS.length);
  });

  it('staff alone calls no customers route', async () => {
    const state = app();
    await run(state, {}, ['--areas', 'staff']);
    expect(state.calls.filter((call) => call.includes('/customers'))).toEqual([]);
    expect(state.customers).toEqual([]);
    expect(state.calls.filter((call) => call.includes('/products'))).toEqual([]);
  });
});

describe('seed: the sections the root may set', () => {
  const WRITES = /^(PUT|DELETE)|POST \/api\/(employees|customers|products)/;

  it('names every closed section its areas need, once, and writes nothing, whether it adds or only checks', async () => {
    for (const argv of [
      ['--areas', 'settings,staff,customers,products,stock,flow'],
      ['--areas', 'settings,staff,customers,products,stock,flow', '--check'],
    ]) {
      const state = app({ shown: STARTING_SHOWN });
      const { status, err, out } = await run(state, {}, argv);
      expect(status).toBe(1);
      expect(err).toEqual([
        'the root may not set: staff, customers, products, prices, flow. Tick them in the console, on the company\'s page "Tài khoản root được phép cài đặt", then run again',
      ]);
      expect(out).toEqual(['signed in as the root of acme-test']);
      expect(state.calls.filter((call) => WRITES.test(call))).toEqual([]);
      expect(state.calls.at(-1)).toBe('POST /api/auth/sign-out');
    }
  });

  it('names only the sections of the areas picked: stock needs none, and an open section is not named', async () => {
    const stock = app({ shown: STARTING_SHOWN });
    expect((await run(stock, {}, ['--areas', 'stock'])).status).toBe(0);
    const some = app({ shown: { ...STARTING_SHOWN, staff: true, products: true } });
    const { status, err } = await run(some, {}, ['--areas', 'staff,customers,products']);
    expect(status).toBe(1);
    expect(err[0]).toContain('the root may not set: customers. Tick');
  });

  it('fills as before where every section the areas need is open, and where no ticks were saved', async () => {
    const open = app({ shown: { ...STARTING_SHOWN, staff: true, customers: true } });
    expect((await run(open, {}, ['--areas', 'staff,customers'])).status).toBe(0);
    const none = app();
    expect(
      (await run(none, {}, ['--areas', 'settings,staff,customers,products,flow'])).status,
    ).toBe(0);
  });
});

describe('seed: the question', () => {
  it('is asked first when --areas is not given, and prints the run that skips it', async () => {
    const state = app();
    const { status, out, shown } = await run(state, { picked: ['customers'] }, []);
    expect(status).toBe(0);
    expect(shown).toEqual([['settings', 'staff', 'customers', 'products', 'stock', 'flow']]);
    expect(out[0]).toBe(
      'chosen: customers; the same run without the question: pnpm seed --kind demo --areas customers',
    );
    expect(state.employees).toEqual([]);
    expect(state.customers).toHaveLength(DEMO_CUSTOMERS.length);
    expect(state.products).toEqual([]);
    const both = await run(app(), { picked: ['products', 'customers', 'staff'] }, ['--check']);
    expect(both.out[0]).toBe(
      'chosen: staff, customers, products; the same run without the question: pnpm seed --kind demo --areas staff,customers,products --check',
    );
  });

  it('is not asked when --areas is given', async () => {
    const { shown, out } = await run(app(), {}, ['--areas', 'customers']);
    expect(shown).toEqual([]);
    expect(out.some((line) => line.startsWith('chosen:'))).toBe(false);
  });

  it('asks the kind first when --kind is not given: an empty answer is the first kind, a word names one, and the line that skips the question is printed', async () => {
    const first = app();
    const a = await run(first, { kind: '' }, ['--areas', 'customers']);
    expect(a.status).toBe(0);
    expect(a.asked[0]).toBe(
      'Which kind of company to fill (demo, cloth, flowers, hardware, sportswear; Enter for demo)?',
    );
    expect(a.asked).toHaveLength(3);
    expect(a.out[0]).toBe(
      'kind: demo; the same run without the question: pnpm seed --kind demo --areas customers',
    );
    // the whole command: the areas and --check are in it
    const checked = await run(app(), { kind: 'cloth' }, ['--areas', 'staff,customers', '--check']);
    expect(checked.out[0]).toBe(
      'kind: cloth; the same run without the question: pnpm seed --kind cloth --areas staff,customers --check',
    );
    expect(first.customers).toHaveLength(DEMO_CUSTOMERS.length);

    const cloth = app();
    const b = await run(cloth, { kind: ' cloth ', picked: ['customers'] }, []);
    expect(b.status).toBe(0);
    expect(b.out[0]).toBe('kind: cloth; the same run without the question: pnpm seed --kind cloth');
    expect(b.out[1]).toBe(
      'chosen: customers; the same run without the question: pnpm seed --kind cloth --areas customers',
    );
    expect(cloth.customers.map((one) => one.code)).toEqual(
      DEMO_KINDS[1].customers.records.map((one) => one.code),
    );
  });

  it('a word that names no kind is exit 2 before the checkboxes, the address or any call', async () => {
    const state = app();
    const { status, err, shown, asked } = await run(state, { kind: 'shop' }, []);
    expect(status).toBe(2);
    expect(err).toEqual(['that is not a kind: demo, cloth, flowers, hardware, sportswear']);
    expect(asked).toHaveLength(1);
    expect(shown).toEqual([]);
    expect(state.calls).toEqual([]);
  });

  it('a stop at it is exit 130 and one at its limit exit 2, before the address is asked', async () => {
    for (const [stop, status] of [
      [new Stop('stopped', 130), 130],
      [new Stop('no answer to the question within 5 minutes', 2), 2],
    ] as const) {
      const asked: string[] = [];
      const err: string[] = [];
      const state = app();
      const code = await runSeed(['--kind', 'demo'], {
        out: () => undefined,
        err: (line) => err.push(line),
        ask: (question) => {
          asked.push(question);
          return Promise.resolve('');
        },
        askSecret: () => Promise.resolve(''),
        pick: () => Promise.reject(stop),
      });
      expect(code).toBe(status);
      expect(err).toEqual([stop.message]);
      expect(asked).toEqual([]);
      expect(state.calls).toEqual([]);
    }
  });
});

describe('seed: --check', () => {
  const WRITES = /^(PUT|DELETE)|POST \/api\/(employees|customers|products)/;

  it('writes nothing, and its counts equal the real run after it', async () => {
    const half = () =>
      app({
        setup: {
          departments: [unit(DEMO_STAFF_SETUP.departments[0])],
          positions: [],
          extra: {},
        },
        version: 'v1',
        customers: [{ ...DEMO_CUSTOMERS[0] }],
        products: [{ ...DEMO_PRODUCTS[0] }],
      });
    for (const make of [app, half]) {
      const checked = make();
      const before = JSON.stringify([
        checked.setup,
        checked.employees,
        checked.customers,
        checked.products,
      ]);
      const a = await run(checked, {}, ['--check']);
      expect(a.status).toBe(0);
      expect(checked.calls.filter((call) => WRITES.test(call))).toEqual([]);
      expect(
        JSON.stringify([checked.setup, checked.employees, checked.customers, checked.products]),
      ).toBe(before);
      expect(checked.calls[0]).toBe('POST /api/auth/sign-in');
      expect(checked.calls.at(-1)).toBe('POST /api/auth/sign-out');
      expect(a.out.at(-1)).toBe('check: nothing was added');

      const real = make();
      const b = await run(real, {}, ['--areas', 'staff,customers,products']);
      const counts = (lines: string[]) =>
        lines
          .filter((line) => /^(people|customers|products): \d+ /.test(line))
          .map((line) => line.replace('would be added', 'added'));
      expect(counts(a.out)).toEqual(counts(b.out));
      const would = a.out
        .filter((line) => line.startsWith('would add '))
        .map((line) => line.slice(10));
      const added = b.out
        .filter((line) => /^(added|setup: added) /.test(line))
        .map((line) => line.replace(/^(setup: added|added) /, ''));
      expect(would.sort()).toEqual(added.sort());
    }
  });

  it('on a company that holds all of it says nothing would be added', async () => {
    const state = app();
    await run(state, {}, ['--areas', 'staff,customers,products']);
    const { out } = await run(state, {}, ['--check']);
    expect(out).toContain('nothing to add: all 6 customers are there');
    expect(out).toContain('nothing to add: all 7 products are there');
    expect(out).toContain(`nothing to add: all ${ALL.length} people are there`);
    expect(out.some((line) => line.startsWith('would add'))).toBe(false);
    expect(CODE).toBe('acme-test');
  });
});
