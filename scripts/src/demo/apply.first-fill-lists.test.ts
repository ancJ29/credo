import {
  type CStorageClient,
  listImportRoute,
  recordKeys,
  storedCustomersSchema,
  storedProductsSchema,
} from '@credo/shared';
import { partOf, putPart } from '@credo/bff/tests/settings';
import { DEMO_CUSTOMER_FIELDS, DEMO_PRODUCT_FIELDS } from '@credo/shared/demo';
import { describe, expect, it, vi } from 'vitest';
import { applyCopy } from './apply';
import { addDays } from './days';
import { writeLedger } from './ledger';
import { brandOf, customersOf, productsOf } from './lists';
import { STAFF_SWITCHES } from './scenarios';
import {
  A1,
  A2,
  B1,
  fresh,
  make,
  tenantOf,
  hooked,
  down,
  asRoot,
  TODAY,
  useCStorage,
} from './apply-support';

/** While on, the scenario's first product has no price, which no import takes. */
const priceless = vi.hoisted(() => ({ on: false }));
vi.mock('./lists', async (original) => {
  const real = await original<typeof import('./lists')>();
  return {
    ...real,
    productsOf: (...asked: Parameters<typeof real.productsOf>) =>
      real
        .productsOf(...asked)
        .map((row, at) => (priceless.on && at === 0 ? { ...row, price: 0 } : row)),
  };
});

useCStorage();

describe('the copy’s customers and products, written by the first fill', () => {
  const listsOf = async (storage: CStorageClient, code: string) => {
    const keys = recordKeys.tenant(await tenantOf(storage, code));
    const customers = storedCustomersSchema.parse((await storage.getRecord(keys.customers))?.data);
    const products = storedProductsSchema.parse((await storage.getRecord(keys.products))?.data);
    return {
      customers: customers.records.map(({ record }) => record),
      products: products.records.map(({ record }) => record),
    };
  };
  const byCode = (a: { code: string }, b: { code: string }) => (a.code < b.code ? -1 : 1);

  it('row 22: the first fill writes the copy’s customers and products through the import routes, every record parsing, and the same client gives the same lists', async () => {
    const storage = await fresh();
    await make(storage, B1);
    const lines: string[] = [];

    const report = await applyCopy(storage, B1, TODAY, (line) => lines.push(line));

    expect(report.status).toBe('ok');
    const { customers, products } = await listsOf(storage, B1.code);
    // the form a record is stamped with when the list is written is not the scenario's
    const strip = <T extends { id: string; schemaVersion?: string }>({
      id: _id,
      schemaVersion: _form,
      ...rest
    }: T) => rest;
    expect(customers.map(strip).sort(byCode)).toEqual(
      customersOf(B1.client, B1.scenario).sort(byCode),
    );
    expect(products.map(strip).sort(byCode)).toEqual(
      productsOf(B1.client, B1.scenario).sort(byCode),
    );
    expect(products).toHaveLength(251);
    expect(products.filter((one) => !one.stocked)).toHaveLength(1);
    expect(lines).toContain(`${B1.code}: 80 customers added`);
    expect(lines).toContain(`${B1.code}: 251 products added`);
  });

  it('row 22: a copy of the same scenario holds the same lists, since they follow the client', async () => {
    const one = await fresh();
    const other = await fresh();
    await make(one, A1);
    await make(other, A2);

    await applyCopy(one, A1, TODAY);
    await applyCopy(other, A2, TODAY);

    const [first, second] = [await listsOf(one, A1.code), await listsOf(other, A2.code)];
    expect(first.customers.map((c) => c.code).sort()).toEqual(
      second.customers.map((c) => c.code).sort(),
    );
    expect(first.customers.map((c) => c.name).sort()).toEqual(
      second.customers.map((c) => c.name).sort(),
    );
  });

  it('row 22: a fill cut after the people finishes on the next run, a code already there skipped and named, the rest added', async () => {
    const storage = await fresh();
    const made = await make(storage, A1);
    const root = await asRoot(storage, A1.code, made.password);
    const id = await tenantOf(storage, A1.code);
    const firstDay = addDays(TODAY, -7);
    await writeLedger(
      storage,
      id,
      { client: 'A', scenario: 'S1', firstDay, lastDay: addDays(firstDay, -1), filled: false },
      null,
    );
    const first = customersOf(A1.client, A1.scenario)[0];
    const placed = await root('POST', listImportRoute('customers'), {
      rows: [{ code: first.code, name: 'Chỗ đã có', extra: {} }],
    });
    expect(placed.statusCode).toBe(200);

    const report = await applyCopy(storage, A1, TODAY);

    expect(report.status).toBe('ok');
    expect(report.skipped).toContain(`${first.code} is already in the customers`);
    const { customers } = await listsOf(storage, A1.code);
    expect(customers).toHaveLength(30);
    expect(customers.find((one) => one.code === first.code)?.name).toBe('Chỗ đã có');
  });

  it('the first fill sets the company’s customers’ own fields, the demo’s two, before the customers that hold their values; a company that has fields of its own keeps them', async () => {
    const storage = await fresh();
    await make(storage, A1);
    await make(storage, A2);
    const mine = [{ ...DEMO_CUSTOMER_FIELDS[1], key: 'mine' }];
    await putPart(storage, await tenantOf(storage, A2.code), 'customer-setup', {
      customFields: mine,
    });

    await applyCopy(storage, A1, TODAY);
    await applyCopy(storage, A2, TODAY);

    expect(
      (await partOf(storage, await tenantOf(storage, A1.code), 'customer-setup'))?.record,
    ).toEqual({ customFields: DEMO_CUSTOMER_FIELDS });
    expect(
      (await partOf(storage, await tenantOf(storage, A2.code), 'customer-setup'))?.record,
    ).toEqual({ customFields: mine });
    const { customers } = await listsOf(storage, A1.code);
    expect(customers.every((one) => typeof one.extra['group'] === 'string')).toBe(true);
  });

  it('the first fill sets the company’s products’ own fields, the demo’s two, before the products that hold their values; a company that has fields of its own keeps them', async () => {
    const storage = await fresh();
    await make(storage, A1);
    await make(storage, A2);
    const mine = [{ ...DEMO_PRODUCT_FIELDS[1], key: 'mine' }];
    await putPart(storage, await tenantOf(storage, A2.code), 'product-setup', {
      customFields: mine,
    });

    await applyCopy(storage, A1, TODAY);
    await applyCopy(storage, A2, TODAY);

    expect(
      (await partOf(storage, await tenantOf(storage, A1.code), 'product-setup'))?.record,
    ).toEqual({ customFields: DEMO_PRODUCT_FIELDS });
    expect(
      (await partOf(storage, await tenantOf(storage, A2.code), 'product-setup'))?.record,
    ).toEqual({ customFields: mine });
    const { products } = await listsOf(storage, A1.code);
    const stocked = products.filter((one) => one.stocked);
    expect(stocked.every((one) => one.extra['brand'] === brandOf(one.name))).toBe(true);
    expect(
      products.filter((one) => !one.stocked).every((one) => one.extra['brand'] === undefined),
    ).toBe(true);
  });

  it('the first fill writes the data set’s switches as credo’s record, and a copy whose operator has set them keeps them', async () => {
    const storage = await fresh();
    await make(storage, A1);
    await make(storage, A2);
    const kept = { ...STAFF_SWITCHES, avatar: !STAFF_SWITCHES.avatar, address: false };
    await putPart(storage, await tenantOf(storage, A2.code), 'staff-switches', kept);

    await applyCopy(storage, A1, TODAY);
    await applyCopy(storage, A2, TODAY);

    const held = async (code: string) =>
      (await partOf(storage, await tenantOf(storage, code), 'staff-switches'))?.record;
    expect(await held(A1.code)).toEqual(STAFF_SWITCHES);
    expect(STAFF_SWITCHES).toMatchObject({ personalPhone: true, birthDate: true, address: true });
    expect(await held(A2.code)).toEqual(kept);
  });

  it('row 22: a refusal other than a code already there stops the run red, naming the list and the code', async () => {
    const storage = await fresh();
    await make(storage, A1);
    const breaking = hooked(storage, {
      beforePut: (key) => (key.includes('.products.') ? Promise.reject(down()) : Promise.resolve()),
    });
    await expect(applyCopy(breaking, A1, TODAY)).rejects.toThrow(
      `POST ${listImportRoute('products')} answered 503`,
    );

    priceless.on = true;
    await expect(applyCopy(storage, A1, TODAY)).rejects.toThrow(
      /products import refused VT-001: invalid/,
    );
    priceless.on = false;
  });
});
