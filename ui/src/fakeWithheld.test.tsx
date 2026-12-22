import { addDays, dayCopy, heldTagFor } from '@credo/shared';
import { DEMO_EMPLOYEES, DEMO_PRODUCTS, DEMO_TODAY } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { closedOn, dayOf } from '../tests/deliveries';
import { docsIn } from '../tests/lists';
import { personOf } from '../tests/staff';
import { ApiError } from './api';
import { createFakeApi } from './fake';

const handleOf = (code: string) =>
  `fake.session.${DEMO_EMPLOYEES.find((one) => one.code === code)!.id}`;
const office = handleOf('EMP-0001');
const warehouse = handleOf('EMP-0004');
const driver = handleOf('EMP-0005');
const yesterday = addDays(DEMO_TODAY, -1);

/** One fake the device of which can be signed in as anyone in turn. */
function shop(first = office) {
  let held = first;
  const api = createFakeApi({
    device: { authId: () => held, operatorAuthId: () => null },
    cue: null,
  });
  return { api, as: (handle: string) => (held = handle) };
}
const hasMoney = (value: unknown) => /"(price|amount|total|payments)"/.test(JSON.stringify(value));
const status = async (answer: Promise<unknown>) =>
  await answer.then(
    () => 'answered',
    (error: unknown) => (error instanceof ApiError ? error.status : 'not an ApiError'),
  );

describe('the fake Api sends the money its person’s sight holds, as the back end does', () => {
  it('sends the products, a day’s orders and a day’s closed days without money to who holds no right to it, and a driver the sums to collect', async () => {
    const { api, as } = shop();
    const days = [yesterday, DEMO_TODAY];
    const full = await Promise.all(days.map((day) => dayOf(api, day)));
    expect(hasMoney(full)).toBe(true);

    as(warehouse);
    expect(hasMoney(await docsIn(api, 'products'))).toBe(false);
    expect(hasMoney(await closedOn(api, yesterday))).toBe(false);
    expect(hasMoney(await Promise.all(days.map((day) => dayOf(api, day))))).toBe(false);
    const ordersToday = await api.ordersCopy(DEMO_TODAY, '');
    expect(hasMoney(ordersToday)).toBe(false);

    // a driver is sent each delivery's total and the day's sums, and no price of a line or of an order
    as(driver);
    const sent = (await dayOf(api, DEMO_TODAY)).records;
    expect(sent.some(({ record }) => record.total !== undefined)).toBe(true);
    expect(sent.some(({ record }) => hasMoney(record.lines))).toBe(false);
    expect((await closedOn(api, yesterday)).some((one) => one.toCollect !== undefined)).toBe(true);
    expect(hasMoney(await docsIn(api, 'products'))).toBe(false);
    expect(hasMoney(await api.ordersCopy(DEMO_TODAY, ''))).toBe(false);
  });

  it('tells a list by a version that names the sight, so one held for another sight is sent whole, and the minute’s check by the same rule', async () => {
    const { api, as } = shop();
    const plain = (await api.productsCopy('')).version;
    expect(plain).not.toContain('.');

    as(warehouse);
    const bare = await api.productsCopy('');
    expect(bare.version).toBe(`${plain}.n`);
    expect(await api.productsCopy(bare.version)).toEqual({ changed: false, version: bare.version });
    expect(await api.productsCopy(plain)).toMatchObject({ changed: true, version: bare.version });
    const orders = dayCopy('orders', DEMO_TODAY);
    const days = (await api.checkCopies({ [orders]: '', products: '' })).moved;
    expect(days['products']?.version).toBe(bare.version);
    expect(days[orders]?.version).toMatch(/\.n$/);
    expect((await api.checkCopies({ products: bare.version })).moved).toEqual({});
    expect(Object.keys((await api.checkCopies({ products: plain })).moved)).toEqual(['products']);

    as(driver);
    expect((await api.deliveriesCopy(DEMO_TODAY, '')).version).toMatch(/\.c$/);
    // the version the office holds is no copy for the warehouse, and the one the warehouse holds none for the office
    as(office);
    expect(await api.productsCopy(bare.version)).toMatchObject({ changed: true, version: plain });
    expect(heldTagFor(plain, 'prices')).toBe(plain);
    // a list with no write holds the version of none
    expect((await api.deliveriesCopy('2026-01-01', '')).version).toBe('');
  });

  it('keeps the stored price in a save by who is sent none, and refuses a save that names a price, 403, and takes an add that names one', async () => {
    const { api, as } = shop('fake.session');
    const warehouseId = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0004')!.id;
    const read = await personOf(api, warehouseId);
    const given = await api.saveEmployee(warehouseId, {
      version: read.version,
      name: read.employee.name,
      extra: {},
      permissions: { 'products.canCreate': true, 'products.canEdit': true },
    });
    expect(given.kind).toBe('saved');
    const [held] = await docsIn(api, 'products');
    const values = { name: 'Đổi tên', unit: held.record.unit, stocked: false, extra: {} };

    as(warehouse);
    expect(
      await status(api.saveProduct(held.record.id, { ...values, version: held.v, price: 1 })),
    ).toBe(403);
    // an add names the new product's price as the back end takes it, and is answered without it
    const added = await api.addProduct({ ...values, code: 'VT-99', price: 5000 });
    if (added.kind !== 'added') throw new Error('added');
    expect(added.doc.record).not.toHaveProperty('price');
    // prices are required by the company: an add that names none is refused as it was
    expect(await status(api.addProduct({ ...values, code: 'VT-98' }))).toBe(400);
    const saved = await api.saveProduct(held.record.id, { ...values, version: held.v });
    expect(saved.kind).toBe('saved');
    if (saved.kind !== 'saved') throw new Error('saved');
    expect(saved.doc.record).not.toHaveProperty('price');

    as(office);
    const after = (await docsIn(api, 'products')).find(
      ({ record }) => record.id === held.record.id,
    )!;
    expect(after.record).toEqual({ ...DEMO_PRODUCTS[0], name: 'Đổi tên', stocked: false });
    expect(after.record.price).toBe(DEMO_PRODUCTS[0].price);
  });

  it('sends the stock’s copy to who may see products and the list read as empty, under a version that says so, to a driver, by the copy and by the minute’s check', async () => {
    const { api, as } = shop();
    await api.countStock(DEMO_PRODUCTS[1].id, { counted: 1_000, version: '' });
    const whole = await api.stockCopy('');
    if (!whole.changed) throw new Error('whole');
    expect(whole.version).not.toContain('.');
    expect(whole.data.records.length).toBeGreaterThan(0);

    as(driver);
    const bare = await api.stockCopy('');
    if (!bare.changed) throw new Error('whole');
    expect(bare.version).toBe(`${whole.version}.w`);
    expect(bare.data.records).toEqual([]);
    expect(await api.stockCopy(bare.version)).toEqual({ changed: false, version: bare.version });
    expect(await api.stockCopy(whole.version)).toMatchObject({
      changed: true,
      version: bare.version,
    });
    const asked = (await api.checkCopies({ stock: '', customers: '' })).moved;
    expect(asked['stock']).toEqual({ version: bare.version, data: { records: [] } });
    expect(asked['customers']).toBeDefined();
    expect((await api.checkCopies({ stock: bare.version })).moved).toEqual({});
    expect(Object.keys((await api.checkCopies({ stock: whole.version })).moved)).toEqual(['stock']);

    // a person who holds the right, holding what the driver held, is sent the list whole
    as(office);
    expect(await api.stockCopy(bare.version)).toMatchObject({
      changed: true,
      version: whole.version,
    });
    expect((await api.checkCopies({ stock: bare.version })).moved['stock']?.version).toBe(
      whole.version,
    );
  });
});
