import { ALL_SHOWN, startingConfig, STARTING_SETTINGS } from '@credo/shared';
import { DEMO_KINDS } from '@credo/shared/demo-kinds';
import { DEMO_PRODUCT_FIELDS, DEMO_PRODUCTS } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { ALL, app, run } from './seed-support';

const AREAS = ['--areas', 'products'];
const STAFF_ROUTES = ['/api/staff-setup', '/api/employees', '/api/copies/staff'];

describe('seed: the products area', () => {
  it('fills an empty company with the demo seven, one at a time, after its own fields, and calls no staff route', async () => {
    const state = app();
    const { status, out, err } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    // the kind's own fields are added first, so every value of them is sent
    expect(state.productFields).toEqual(DEMO_PRODUCT_FIELDS);
    expect(
      state.products.map((one) => [
        one.code,
        one.name,
        one.unit,
        one.price,
        one.stocked,
        one.extra,
      ]),
    ).toEqual(
      DEMO_PRODUCTS.map((one) => [one.code, one.name, one.unit, one.price, one.stocked, one.extra]),
    );
    expect(out.filter((line) => line.startsWith('left out: '))).toEqual([]);
    expect(out).toContain('products: added the own field Thương hiệu');
    expect(out).toContain(`added ${DEMO_PRODUCTS[0].code} ${DEMO_PRODUCTS[0].name}`);
    expect(out.at(-1)).toBe(`products: ${DEMO_PRODUCTS.length} added, 0 already there`);
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/config',
      'GET /api/product-setup',
      'PUT /api/product-setup',
      'GET /api/copies/products',
      'GET /api/config',
      ...DEMO_PRODUCTS.map(() => 'POST /api/products'),
      'POST /api/auth/sign-out',
    ]);
    // the kind gives its products no starting stock: no stock route is called
    expect(state.calls.filter((call) => call.includes('/stock'))).toEqual([]);
    for (const route of STAFF_ROUTES) {
      expect(state.calls.filter((call) => call.includes(route))).toEqual([]);
    }
    // each add is the code, the name, the unit, the price, whether it is stocked and the extra, as a clerk's add sends them
    expect(JSON.parse(state.bodies[6])).toEqual({
      code: 'DV-001',
      name: DEMO_PRODUCTS[0].name,
      unit: 'chuyến',
      price: 150_000,
      stocked: false,
      extra: DEMO_PRODUCTS[0].extra,
    });
  });

  it('adds only the own fields the company lacks, and a company whose products group credo hides gets the products without them, said once', async () => {
    const state = app({ productFields: [DEMO_PRODUCT_FIELDS[0]] });
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(state.productFields).toEqual(DEMO_PRODUCT_FIELDS);
    expect(out).toContain('products: added the own field Khối lượng (kg)');
    expect(out).not.toContain('products: added the own field Thương hiệu');

    const hidden = app({
      productFields: [DEMO_PRODUCT_FIELDS[0]],
      fieldVersions: { customers: '', products: 'V1' },
      refuse: { 'PUT /api/product-setup': { status: 403, body: { error: 'Forbidden' } } },
    });
    const shut = await run(hidden, {}, AREAS);
    expect(shut.status).toBe(0);
    expect(hidden.products.map((one) => one.extra['brand'])).toEqual(
      DEMO_PRODUCTS.map((one) => one.extra['brand']),
    );
    expect(hidden.products.some((one) => 'weight' in one.extra)).toBe(false);
    expect(shut.out.filter((line) => line.startsWith('left out: '))).toEqual([
      "left out: the kind's own fields of products (credo does not show the company this group)",
      "left out: the kind's own fields of products (the company does not have them)",
    ]);

    const both = app({ productFields: DEMO_PRODUCT_FIELDS });
    const full = await run(both, {}, AREAS);
    expect(both.calls).not.toContain('PUT /api/product-setup');
    expect(both.products.map((one) => one.extra)).toEqual(DEMO_PRODUCTS.map((one) => one.extra));
    expect(full.out.some((line) => line.startsWith('left out: '))).toBe(false);
  });

  it('a second run adds nothing and says so', async () => {
    const state = app();
    await run(state, {}, AREAS);
    const before = state.calls.length;
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(out.at(-1)).toBe(`nothing to add: all ${DEMO_PRODUCTS.length} products are there`);
    expect(state.calls.slice(before).filter((call) => call.startsWith('POST /api/p'))).toEqual([]);
    expect(state.products).toHaveLength(DEMO_PRODUCTS.length);
  });

  it('adds only what is missing, a product held by its code alone whatever its name', async () => {
    const state = app({ products: [{ ...DEMO_PRODUCTS[1], name: 'Another name' }] });
    const { out } = await run(state, {}, AREAS);
    expect(out.at(-1)).toBe('products: 6 added, 1 already there');
    expect(state.products.filter((one) => one.code === 'VT-001')).toHaveLength(1);
    expect(state.products[0].name).toBe('Another name');
  });

  it('a company with a product of its own gets none of the kind’s, says so, and --check says the same; its own fields are still added', async () => {
    const own = {
      id: 'own-1',
      code: 'REAL-1',
      name: 'A real product',
      unit: 'cái',
      stocked: false,
      extra: {},
    };
    const state = app({ products: [own] });
    const { status, out } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(out).toContain("products: the company keeps its own, so none of the kind's are added");
    expect(out.some((line) => line.startsWith('added '))).toBe(false);
    expect(state.products).toEqual([own]);
    expect(state.productFields).toEqual(DEMO_PRODUCT_FIELDS);
    const checked = await run(app({ products: [own] }), {}, [...AREAS, '--check']);
    expect(checked.out).toContain(
      "products: the company keeps its own, so none of the kind's are added",
    );
    expect(checked.out.some((line) => line.startsWith('would add '))).toBe(false);
  });

  it('a list with a product that has no name is an answer that cannot be read', async () => {
    const { name: _name, ...nameless } = DEMO_PRODUCTS[1];
    const state = app({ products: [nameless as never] });
    const { status, err } = await run(state, {}, AREAS);
    expect(status).toBe(1);
    expect(err).toEqual(["the app's answer for the product list could not be read"]);
    expect(state.calls).not.toContain('POST /api/products');
  });

  it('a 409 on an add is read as already there, and the run goes on', async () => {
    const state = app({
      refuse: { 'POST /api/products': { status: 409, body: { error: 'Conflict' }, at: 2 } },
    });
    const { status, out, err } = await run(state, {}, AREAS);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(out).toContain('VT-001 is already there (its code is taken); left as it is');
    expect(out.at(-1)).toBe('products: 6 added, 1 already there');
  });

  it('a refusal midway, after the staff were added, says how many of each, and still signs out', async () => {
    const state = app({
      refuse: { 'POST /api/products': { status: 403, body: { error: 'Forbidden' }, at: 3 } },
    });
    const { status, err } = await run(state, {}, ['--areas', 'staff,products']);
    expect(status).toBe(1);
    expect(err).toEqual([
      'POST /api/products was refused with 403: Forbidden',
      `stopped after adding ${ALL.length} people and 2 products`,
    ]);
    expect(state.calls.at(-1)).toBe('POST /api/auth/sign-out');
  });

  it('a refusal at the first product says nothing was added of them, only the people', async () => {
    const state = app({
      refuse: { 'POST /api/products': { status: 403, body: { error: 'Forbidden' }, at: 1 } },
    });
    const { err } = await run(state, {}, ['--areas', 'staff,products']);
    expect(err[1]).toBe(`stopped after adding ${ALL.length} people and 0 products`);
    const alone = app({
      refuse: { 'POST /api/products': { status: 403, body: { error: 'Forbidden' }, at: 1 } },
    });
    expect((await run(alone, {}, AREAS)).err).toEqual([
      'POST /api/products was refused with 403: Forbidden',
    ]);
  });

  it('an answer that cannot be read is a refusal, never a crash', async () => {
    const list = app({
      refuse: { 'GET /api/copies/products': { status: 200, body: { nothing: true } } },
    });
    expect((await run(list, {}, AREAS)).err).toEqual([
      "the app's answer for the product list could not be read",
    ]);
    const added = app({ refuse: { 'POST /api/products': { status: 201, body: {} } } });
    expect((await run(added, {}, AREAS)).err[0]).toContain('the add of DV-001 could not be read');
  });

  it('--check reads and says what it would add, and writes nothing', async () => {
    const state = app();
    const { status, out } = await run(state, {}, [...AREAS, '--check']);
    expect(status).toBe(0);
    expect(out.filter((line) => line.startsWith('would add '))).toEqual(
      DEMO_PRODUCTS.map((one) => `would add ${one.code} ${one.name}`),
    );
    expect(out.at(-2)).toBe(`products: ${DEMO_PRODUCTS.length} would be added, 0 already there`);
    expect(out.at(-1)).toBe('check: nothing was added');
    expect(state.calls).toEqual([
      'POST /api/auth/sign-in',
      'GET /api/config',
      'GET /api/product-setup',
      'GET /api/copies/products',
      'GET /api/config',
      'POST /api/auth/sign-out',
    ]);
    expect(state.products).toEqual([]);
    expect(state.productFields).toEqual([]);
  });

  it('a company that requires prices takes no product without one: it is skipped with one line, a priced one is added, and the run goes on', async () => {
    const cloth = DEMO_KINDS.find((kind) => kind.key === 'cloth')!;
    const first = cloth.products.records[0];
    const priced = first.price;
    first.price = 150_000;
    try {
      const state = app({ config: { ...startingConfig('Acme'), prices: true } });
      const { status, out, err } = await run(state, {}, ['--kind', 'cloth', ...AREAS]);
      expect(status).toBe(0);
      expect(err).toEqual([]);
      expect(out).toContain(
        `${cloth.products.records[1].code} skipped: it has no price and the company requires one`,
      );
      expect(out.at(-1)).toBe('products: 1 added, 0 already there, 49 skipped');
      expect(state.products.map((one) => one.code)).toEqual([first.code]);
      // the company that chose no prices takes them all, and a check ahead of the settings reads them as the kind sets them
      const free = await run(app({ config: { ...startingConfig('Acme'), prices: false } }), {}, [
        '--kind',
        'cloth',
        ...AREAS,
        '--check',
      ]);
      expect(free.out.at(-2)).toBe('products: 50 would be added, 0 already there');
      const ahead = await run(app(), {}, [
        '--kind',
        'cloth',
        '--areas',
        'settings,products',
        '--check',
      ]);
      expect(ahead.out.at(-2)).toBe('products: 50 would be added, 0 already there');
      const alone = await run(app(), {}, ['--kind', 'cloth', ...AREAS, '--check']);
      expect(alone.out.at(-2)).toBe('products: 1 would be added, 0 already there, 49 skipped');
      // none of them priced: nothing is added, every one is said skipped
      first.price = priced;
      const none = await run(app({ config: { ...startingConfig('Acme'), prices: true } }), {}, [
        '--kind',
        'cloth',
        ...AREAS,
      ]);
      expect(none.status).toBe(0);
      expect(none.out.at(-1)).toBe('nothing to add: 0 products are there, 50 skipped');
    } finally {
      first.price = priced;
    }
  });

  it('fills a company as `pnpm local up` makes one with the sportswear twenty, no price required of them, and a second run adds nothing', async () => {
    const sportswear = DEMO_KINDS.find((kind) => kind.key === 'sportswear')!;
    const argv = ['--kind', 'sportswear', '--areas', 'settings,products'];
    const state = app({ config: startingConfig('Acme', STARTING_SETTINGS), shown: ALL_SHOWN });
    const { status, out, err } = await run(state, {}, argv);
    expect(status).toBe(0);
    expect(err).toEqual([]);
    expect(out).toContain('settings: set prices not required');
    expect(out.at(-1)).toBe('products: 20 added, 0 already there');
    expect(state.config.prices).toBe(false);
    expect(state.productFields).toEqual(sportswear.products.fields);
    expect(state.products.map((one) => [one.code, one.price, one.extra])).toEqual(
      sportswear.products.records.map((one) => [one.code, undefined, one.extra]),
    );

    const again = await run(state, {}, argv);
    expect(again.out.slice(1)).toEqual([
      'settings: nothing to set',
      'nothing to add: all 20 products are there',
    ]);
    expect(state.products).toHaveLength(20);
  });
});
