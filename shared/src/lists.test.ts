import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  DEMO_CUSTOMER_IMPORT_ROWS,
  DEMO_CUSTOMERS,
  DEMO_PRODUCT_IMPORT_ROWS,
  DEMO_PRODUCTS,
  demoId,
} from './demo';
import { ADDRESS_MAX } from './point';
import {
  ADDRESSES_MAX,
  addCustomerRequestSchema,
  CUSTOMER_KIND,
  customerPlaces,
  usualPlaceOf,
  deliveryPlaceSchema,
  mapUrlIsValid,
  addProductRequestSchema,
  CUSTOMER_NUMBERING,
  customerAddedAs,
  productAddedAs,
  customerDocSchema,
  deletedRecordSchema,
  importCustomerRowSchema,
  importProductRowSchema,
  PRODUCT_NUMBERING,
  customersCopySchema,
  customerSchema,
  importCustomersReplySchema,
  importProductsReplySchema,
  PRICE_MAX,
  priceSchema,
  PRODUCT_KIND,
  productDocSchema,
  productsCopySchema,
  productSchema,
  saveCustomerRequestSchema,
  savedCustomerSchema,
  savedProductSchema,
  saveProductRequestSchema,
  storedCustomersSchema,
  storedProductsSchema,
  UNIT_MAX,
} from './lists';
import { addDays } from './orders';
import { recordKeys } from './records';
import { stamped } from './schema-forms';
import {
  COPIES_ROUTE,
  copiesReplySchema,
  copiesRequestSchema,
  copyQuerySchema,
  versionAfter,
  copyPartsOf,
  copyRoute,
  dayCopy,
  listImportRoute,
  ROUTES,
} from './wire';

const id = demoId(1);
const tag = demoId(99);

describe('the customer and the product', () => {
  it('Each customer and product is one record under a minted id, with a code in capitals and a name; a product also a unit and a price in whole đồng; everything else is in `extra`', () => {
    const customer = { id, code: 'KH-1', name: 'Một', extra: { phone: '0900' } };
    const product = {
      id,
      code: 'VT-1',
      name: 'Một',
      unit: 'bao',
      price: 5000,
      stocked: true,
      extra: {},
    };

    expect(customerSchema.safeParse(customer).data).toEqual(customer);
    expect(productSchema.safeParse(product).data).toEqual(product);
    // a record written before `extra` existed reads as having none
    expect(customerSchema.safeParse({ id, code: 'KH-1', name: 'Một' }).data?.extra).toEqual({});
    for (const bad of [
      { ...customer, id: 'not-an-id' },
      { ...customer, code: 'kh-1' },
      { ...customer, code: 'K' },
      { ...customer, name: '' },
      { ...customer, phone: '0900' },
    ]) {
      expect(customerSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
    for (const bad of [
      { ...product, unit: '' },
      { ...product, unit: 'x'.repeat(UNIT_MAX + 1) },
      { ...product, price: 0 },
      { ...product, price: 95.5 },
      { ...product, price: PRICE_MAX + 1 },
      { ...product, price: '5000' },
      { ...product, stocked: 'Có' },
      { id, code: 'VT-1', name: 'Một', unit: 'bao', price: 5000, extra: {} },
    ]) {
      expect(productSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });

  it('A price is a whole number of đồng from 1 to 10¹²', () => {
    expect([1, 95_000, PRICE_MAX].map((price) => priceSchema.safeParse(price).success)).toEqual([
      true,
      true,
      true,
    ]);
    expect(
      [0, -1, 1.5, PRICE_MAX + 1].map((price) => priceSchema.safeParse(price).success),
    ).toEqual([false, false, false, false]);
  });
});

describe('a list stored whole', () => {
  // stamped with the newest form, as a record written now is: a record with none is read as the first and migrated
  const customers = DEMO_CUSTOMERS.map((customer) => stamped(CUSTOMER_KIND, customer));
  const LISTS = [
    { stored: storedCustomersSchema, copy: customersCopySchema, records: customers },
    {
      stored: storedProductsSchema,
      copy: productsCopySchema,
      records: DEMO_PRODUCTS.map((product) => stamped(PRODUCT_KIND, product)),
    },
  ];

  it('Each list is its records, each with a version beside it, and the last numbers given; before any number is given it holds none', () => {
    for (const { stored, records } of LISTS) {
      const docs = records.map((record) => ({ v: tag, record }));
      const list = { numbering: { 'KH-': 7 }, records: docs };
      expect(stored.safeParse(list).data).toEqual(list);
      expect(stored.safeParse({ records: [] }).data).toEqual({ records: [] });
      for (const bad of [
        { records: [{ record: records[0] }] },
        { records: [{ v: tag, record: {} }] },
        { numbering: { 'KH-': 'x' }, records: [] },
      ]) {
        expect(stored.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
      }
      // a field this version does not know is kept, in the list, beside `v` and in the record
      const later = {
        records: [{ v: tag, later: 1, record: { ...records[0], later: 2 } }],
        later: 3,
      };
      expect(stored.safeParse(later).data).toEqual(later);
    }
    // a customer is no product: its unit and price are missing (a product read as a customer keeps its
    // fields, as any record with fields this version does not know)
    const customer = { records: [{ v: tag, record: DEMO_CUSTOMERS[0] }] };
    expect(storedProductsSchema.safeParse(customer).success).toBe(false);
  });

  it('Nothing that signs a person in has a place in a list: no key of its schema is a password, a secret, a passkey or a session', () => {
    /** Every key a JSON schema names, however deep. */
    const keysOf = (schema: unknown): string[] =>
      typeof schema === 'object' && schema !== null
        ? Object.entries(schema).flatMap(([key, value]) => [
            ...(key === 'properties' ? Object.keys(value as object) : []),
            ...keysOf(value),
          ])
        : [];
    for (const { stored } of LISTS) {
      const keys = keysOf(z.toJSONSchema(stored, { io: 'input', unrepresentable: 'any' }));
      expect(keys).toContain('code');
      expect(
        keys.filter((key) => /hash|secret|password|passkey|session|generation|token/i.test(key)),
      ).toEqual([]);
    }
  });

  it('An add or a save answers the record as its list keeps it and how the list moved; a delete, how it moved', () => {
    const copy = { before: '', after: tag };
    const saved = { v: tag, record: stamped(CUSTOMER_KIND, DEMO_CUSTOMERS[0]), copy };
    expect(savedCustomerSchema.safeParse(saved).data).toEqual(saved);
    expect(savedProductSchema.safeParse({ v: tag, record: DEMO_PRODUCTS[0], copy }).success).toBe(
      true,
    );
    expect(savedProductSchema.safeParse(saved).success).toBe(false);
    expect(deletedRecordSchema.safeParse({ copy }).data).toEqual({ copy });
    // a write leaves the list at a version, whatever it was at before
    expect(deletedRecordSchema.safeParse({ copy: { before: tag, after: '' } }).success).toBe(false);
  });
});

describe('the customer’s save', () => {
  it('A customer is read with its version, and saved over one: the name and `extra`, a code that may be left out or typed in any case, any other field and a code that is no code refused', () => {
    expect(customerDocSchema.safeParse({ v: tag, record: DEMO_CUSTOMERS[0] }).success).toBe(true);
    expect(customerDocSchema.safeParse({ record: DEMO_CUSTOMERS[0] }).success).toBe(false);
    const save = { version: tag, name: ' Một ', extra: { phone: '0900' } };
    expect(saveCustomerRequestSchema.safeParse(save).data).toEqual({ ...save, name: 'Một' });
    expect(saveCustomerRequestSchema.safeParse({ ...save, code: 'kh-2' }).data?.code).toBe('kh-2');
    for (const bad of [
      { ...save, code: 'a b' },
      { ...save, id },
      { ...save, name: ' ' },
      { version: tag, name: 'Một' },
      { name: 'Một', extra: {} },
      { ...save, version: 'c1' },
    ]) {
      expect(saveCustomerRequestSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('the product’s save', () => {
  it('A product is read with its version, and saved over one: the name, unit, price, stock and `extra`, a code that may be left out or typed in any case, any other field and a code that is no code refused, and a price that is not whole and above zero', () => {
    expect(productDocSchema.safeParse({ v: tag, record: DEMO_PRODUCTS[0] }).success).toBe(true);
    expect(productDocSchema.safeParse({ record: DEMO_PRODUCTS[0] }).success).toBe(false);
    const save = {
      version: tag,
      name: ' Xi măng ',
      unit: ' bao ',
      price: 95000,
      stocked: false,
      extra: { note: 'x' },
    };
    expect(saveProductRequestSchema.safeParse(save).data).toEqual({
      ...save,
      name: 'Xi măng',
      unit: 'bao',
    });
    expect(saveProductRequestSchema.safeParse({ ...save, code: 'vt-2' }).data?.code).toBe('vt-2');
    for (const bad of [
      { ...save, code: 'a b' },
      { ...save, id },
      { ...save, name: ' ' },
      { ...save, unit: ' ' },
      { ...save, unit: 'x'.repeat(UNIT_MAX + 1) },
      { ...save, price: 0 },
      { ...save, price: -5 },
      { ...save, price: 95000.5 },
      { ...save, price: '95000' },
      { ...save, stocked: 'yes' },
      { ...save, version: 'p1' },
      { version: tag, name: 'Một', unit: 'bao', price: 1, stocked: true },
    ]) {
      expect(saveProductRequestSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('the add requests', () => {
  it('A customer needs a name; a product a name, a unit and a price; a code may be left out of an add and not of an import row, and is read in any case', () => {
    const customer = { code: 'kh-1', name: ' Một ', extra: {} };
    const product = {
      code: 'vt-1',
      name: 'Một',
      unit: ' bao ',
      price: 5000,
      stocked: false,
      extra: {},
    };

    expect(addCustomerRequestSchema.safeParse(customer).data).toEqual({
      code: 'kh-1',
      name: 'Một',
      extra: {},
    });
    expect(addProductRequestSchema.safeParse(product).data).toMatchObject({ unit: 'bao' });
    for (const missing of ['name', 'extra'] as const) {
      const { [missing]: _left, ...rest } = customer;
      expect(addCustomerRequestSchema.safeParse(rest).success, missing).toBe(false);
    }
    for (const missing of ['name', 'unit', 'stocked', 'extra'] as const) {
      const { [missing]: _left, ...rest } = product;
      expect(addProductRequestSchema.safeParse(rest).success, missing).toBe(false);
    }
    // a price may be left out: a company may run with none
    const { price: _noPrice, ...priceless } = product;
    expect(addProductRequestSchema.safeParse(priceless).data).not.toHaveProperty('price');
    expect(addProductRequestSchema.safeParse({ ...product, price: 0 }).success).toBe(false);
    // the code may be left out of an add by hand, and never out of an import's row
    const { code: _customerCode, ...customerBare } = customer;
    const { code: _productCode, ...productBare } = product;
    expect(addCustomerRequestSchema.safeParse(customerBare).success).toBe(true);
    expect(addProductRequestSchema.safeParse(productBare).success).toBe(true);
    expect(importCustomerRowSchema.safeParse(customerBare).success).toBe(false);
    expect(importProductRowSchema.safeParse(productBare).success).toBe(false);
    expect(importCustomerRowSchema.safeParse(customer).success).toBe(true);
    expect(importProductRowSchema.safeParse(product).success).toBe(true);
    expect(CUSTOMER_NUMBERING).toEqual({ prefix: 'KH-', digits: 3 });
    expect(PRODUCT_NUMBERING).toEqual({ prefix: 'SP-', digits: 3 });
    expect(addCustomerRequestSchema.safeParse({ ...customer, code: 'a b' }).success).toBe(false);
    expect(addProductRequestSchema.safeParse({ ...product, price: 95.5 }).success).toBe(false);
    // an add may carry the page's own id: a ulid, never any other text, and an import row never one
    expect(addCustomerRequestSchema.safeParse({ ...customer, id }).success).toBe(true);
    expect(addProductRequestSchema.safeParse({ ...product, id }).success).toBe(true);
    expect(addCustomerRequestSchema.safeParse({ ...customer, id: 'not-an-id' }).success).toBe(
      false,
    );
    expect(addProductRequestSchema.safeParse({ ...product, id: 'not-an-id' }).success).toBe(false);
    expect(importCustomerRowSchema.safeParse({ ...customer, id }).success).toBe(false);
    expect(importProductRowSchema.safeParse({ ...product, id }).success).toBe(false);
  });

  it('A record holds what an add sent when every value sent equals its own, the code only where one was typed; what the server made is never compared', () => {
    const customer = { id, code: 'KH-001', name: 'Một', extra: { note: 'a' } };
    const sent = { name: 'Một', extra: { note: 'a' } };
    expect(customerAddedAs(sent, customer)).toBe(true);
    expect(customerAddedAs({ ...sent, code: ' kh-001 ' }, customer)).toBe(true);
    expect(customerAddedAs({ ...sent, code: 'kh-002' }, customer)).toBe(false);
    expect(customerAddedAs({ ...sent, name: 'Hai' }, customer)).toBe(false);
    expect(customerAddedAs({ ...sent, extra: {} }, customer)).toBe(false);

    const product = {
      id,
      code: 'SP-001',
      name: 'Một',
      unit: 'bao',
      price: 5000,
      stocked: true,
      extra: {},
    };
    const asked = { name: 'Một', unit: 'bao', price: 5000, stocked: true, extra: {} };
    expect(productAddedAs(asked, product)).toBe(true);
    expect(productAddedAs({ ...asked, code: 'sp-001' }, product)).toBe(true);
    for (const other of [
      { code: 'SP-009' },
      { name: 'Hai' },
      { unit: 'kg' },
      { price: 5001 },
      { stocked: false },
      { extra: { x: 1 } },
    ]) {
      expect(productAddedAs({ ...asked, ...other }, product), JSON.stringify(other)).toBe(false);
    }
  });
});

describe('the import’s reply', () => {
  it('holds one result for each row, in order: the record added, or why it was not', () => {
    const customer = { id, code: 'KH-1', name: 'Một', extra: {} };
    const reply = {
      results: [
        { kind: 'added', record: customer },
        { kind: 'refused', reason: 'taken' },
        { kind: 'refused', reason: 'invalid' },
        { kind: 'refused', reason: 'busy' },
      ],
    };

    expect(importCustomersReplySchema.safeParse(reply).data).toEqual(reply);
    expect(importProductsReplySchema.safeParse(reply).success).toBe(false);
    expect(
      importCustomersReplySchema.safeParse({ results: [{ kind: 'refused', reason: 'other' }] })
        .success,
    ).toBe(false);
    expect(importCustomersReplySchema.safeParse({ results: [{ kind: 'added' }] }).success).toBe(
      false,
    );
  });
});

describe('the routes and the keys', () => {
  it('Each list is a route, with its import under it, and one record of the tenant’s', () => {
    expect(ROUTES.customers).toBe('/api/customers');
    expect(ROUTES.products).toBe('/api/products');
    expect(listImportRoute('customers')).toBe('/api/customers/import');
    expect(listImportRoute('products')).toBe('/api/products/import');
    const tenant = recordKeys.tenant(id);
    expect(tenant.customers).toBe(`tenant.${id}.customers.list`);
    expect(tenant.products).toBe(`tenant.${id}.products.list`);
    expect(tenant.customers.startsWith(tenant.all)).toBe(true);
  });
});

describe('the copies of the lists', () => {
  it('Each list is one copy route, and its answer is no change or the list as it is stored, at the tag it is stored under', () => {
    expect(copyRoute('customers')).toBe('/api/copies/customers');
    expect(copyRoute('products')).toBe('/api/copies/products');
    const data = { records: [] };
    for (const schema of [customersCopySchema, productsCopySchema]) {
      const reads = (reply: object) => schema.safeParse(reply).success;
      expect(reads({ changed: false, version: tag })).toBe(true);
      expect(reads({ changed: true, version: tag, data })).toBe(true);
      // a list no write has made yet is at none
      expect(reads({ changed: true, version: '', data })).toBe(true);
      expect(reads({ changed: false, version: '' })).toBe(false);
      expect(reads({ changed: true, version: 'a', data })).toBe(false);
      expect(reads({ changed: true, version: tag, data: { records: [{}] } })).toBe(false);
      expect(reads({ changed: true, version: tag })).toBe(false);
    }
    expect(copyQuerySchema.safeParse({ version: tag }).success).toBe(true);
    expect(copyQuerySchema.safeParse({ version: '' }).success).toBe(false);
    expect(copyQuerySchema.safeParse({ version: tag, renew: '0' }).success).toBe(false);
  });

  it('Move by the list’s part of their version alone where they hold the list a write found, and say nothing of it at any other', () => {
    const [before, after] = [demoId(1), demoId(2)];
    expect(versionAfter(before, { before, after })).toBe(after);
    expect(versionAfter('', { before: '', after })).toBe(after);
    // the staff's: its list's tag, then what else the copy is made from and the build
    expect(versionAfter(`${before}.${tag}....dev`, { before, after })).toBe(
      `${after}.${tag}....dev`,
    );
    expect(versionAfter(`.${tag}....dev`, { before: '', after })).toBe(`${after}.${tag}....dev`);
    for (const held of [tag, '', `${tag}.${before}....dev`]) {
      expect(versionAfter(held, { before, after }), held).toBe('');
    }
  });

  it('Are read in one call, each by the version held, none or no version, which names at least one and may say that no person asks; the answer brings those that moved, names those left for the next, and says who asks', () => {
    expect(COPIES_ROUTE).toBe('/api/copies');
    const asks = (held: object, more: object = {}) =>
      copiesRequestSchema.safeParse({ held, ...more }).success;
    expect(asks({ staff: `${tag}.....dev`, customers: tag, products: '' })).toBe(true);
    expect(asks({ products: tag, orders: null })).toBe(false);
    expect(asks({ products: null })).toBe(true);
    expect(asks({ products: tag }, { renew: false })).toBe(true);
    expect(asks({ products: tag }, { renew: true })).toBe(false);
    expect(asks({})).toBe(false);
    expect(asks({ orders: tag })).toBe(false);
    expect(asks({ customers: 'a' })).toBe(false);
    const user = { name: 'lan', root: false, permissions: { 'staff.canView': true } };
    const answers = (reply: object) => copiesReplySchema.safeParse(reply).success;
    const whole = { version: tag, data: { records: [] } };
    const none = { moved: {}, left: [], failed: [], user };
    const day = 'orders/2026-12-13';
    expect(answers({ ...none, moved: { products: whole }, left: ['staff'], failed: [day] })).toBe(
      true,
    );
    expect(answers({ ...none, moved: { [day]: { ...whole, version: '' } } })).toBe(true);
    expect(answers({ ...none, moved: { orders: whole } })).toBe(false);
    expect(answers({ ...none, left: ['orders'] })).toBe(false);
    expect(answers({ ...none, failed: ['orders'] })).toBe(false);
    expect(answers({ ...none, user: undefined })).toBe(false);
    // a list kept by day is named with its day, a real one, and no other list is
    expect(dayCopy('deliveries', '2026-12-13')).toBe('deliveries/2026-12-13');
    expect(copyRoute('deliveries/2026-12-13')).toBe('/api/copies/deliveries/2026-12-13');
    expect(copyPartsOf('deliveries/2026-12-13')).toEqual({ kind: 'deliveries', day: '2026-12-13' });
    expect(copyPartsOf('staff')).toEqual({ kind: 'staff', day: undefined });
    expect(asks({ 'deliveries/2026-12-13': '', 'deliveries/2026-12-14': demoId(1) })).toBe(true);
    expect(asks({ 'orders/2026-12-13': demoId(1) })).toBe(true);
    expect(copyPartsOf('closed-days/2026-12-13')).toEqual({
      kind: 'closed-days',
      day: '2026-12-13',
    });
    expect(asks({ 'closed-days/2026-12-13': '' })).toBe(true);
    expect(asks({ 'closed-days/2026-02-30': '', 'closed-days': '' })).toBe(false);
    for (const name of ['deliveries', 'deliveries/', 'deliveries/2026-02-30', 'staff/2026-12-13'])
      expect(asks({ [name]: '' }), name).toBe(false);
    // as many as one call to the store reads the tags of, the staff's five among them
    const days = (count: number) =>
      Object.fromEntries(
        Array.from({ length: count }, (_, n) => [
          dayCopy('deliveries', addDays('2026-12-13', -n)),
          '',
        ]),
      );
    expect(asks({ staff: '', ...days(59) })).toBe(true);
    expect(asks({ staff: '', ...days(60) })).toBe(false);
  });
});

describe('the demo data set’s lists', () => {
  it('One data set gives six customers and seven products the BFF would take, in code order, with the codes used once; every name, phone and address invented', () => {
    expect(DEMO_CUSTOMERS).toHaveLength(6);
    expect(DEMO_PRODUCTS).toHaveLength(7);
    for (const record of DEMO_CUSTOMERS) {
      expect(customerSchema.safeParse(record).data, record.code).toEqual(record);
    }
    for (const record of DEMO_PRODUCTS) {
      expect(productSchema.safeParse(record).data, record.code).toEqual(record);
    }
    for (const list of [DEMO_CUSTOMERS, DEMO_PRODUCTS]) {
      const codes = list.map((record) => record.code);
      expect(codes).toEqual([...codes].sort());
      expect(new Set(codes).size).toBe(codes.length);
      expect(new Set(list.map((record) => record.id)).size).toBe(codes.length);
    }
    expect(new Set([...DEMO_CUSTOMERS, ...DEMO_PRODUCTS].map((record) => record.id)).size).toBe(13);
    // the products are by the bag, the tonne, the thousand and the cubic metre
    expect(new Set(DEMO_PRODUCTS.map((record) => record.unit))).toEqual(
      new Set(['bao', 'm³', 'nghìn viên', 'tấn', 'thùng', 'chuyến']),
    );
    // one is not stocked: a delivery fee, by the trip
    expect(DEMO_PRODUCTS.filter((record) => !record.stocked).map((record) => record.code)).toEqual([
      'DV-001',
    ]);
  });

  it('Each list’s import rows are three that hold, one whose code the list has and one refused', () => {
    const customerCodes = new Set(DEMO_CUSTOMERS.map((record) => record.code));
    const productCodes = new Set(DEMO_PRODUCTS.map((record) => record.code));
    const ask = (row: object) => ({ extra: {}, ...row });

    expect(DEMO_CUSTOMER_IMPORT_ROWS).toHaveLength(5);
    expect(DEMO_CUSTOMER_IMPORT_ROWS.map((row) => customerCodes.has(row.code ?? ''))).toEqual([
      false,
      false,
      false,
      true,
      false,
    ]);
    expect(
      DEMO_CUSTOMER_IMPORT_ROWS.map(
        (row) => importCustomerRowSchema.safeParse(ask({ code: row.code, name: row.name })).success,
      ),
    ).toEqual([true, true, true, true, false]);
    expect(DEMO_PRODUCT_IMPORT_ROWS).toHaveLength(5);
    expect(DEMO_PRODUCT_IMPORT_ROWS.map((row) => productCodes.has(row.code ?? ''))).toEqual([
      false,
      false,
      false,
      true,
      false,
    ]);
    expect(DEMO_PRODUCT_IMPORT_ROWS.at(-1)?.price).toBe('thương lượng');
  });
});

describe('a Google Maps link', () => {
  it('is an https link on a Maps host: maps.app.goo.gl, goo.gl/maps, maps.google.*, or google.* under /maps', () => {
    for (const url of [
      'https://maps.app.goo.gl/abc',
      'https://goo.gl/maps/abc',
      'https://maps.google.com/?q=1',
      'https://maps.google.com.vn/x',
      'https://www.google.com/maps/place/x',
      'https://google.com.vn/maps',
      'https://google.com/maps/dir/a/b',
      'https://google.co.uk/maps',
      'https://www.google.de/maps/place/x',
      'https://maps.google.co.jp/maps',
    ]) {
      expect(mapUrlIsValid(url), url).toBe(true);
    }
    for (const url of [
      'http://maps.app.goo.gl/abc',
      'not a link',
      '',
      'https://goo.gl/abc',
      'https://goo.gl/mapsx',
      'https://www.google.com/search',
      'https://www.google.com/mapsx',
      'https://evil.com/maps',
      'https://maps.app.goo.gl.evil.com/abc',
      'https://maps.google.com.evil/x',
      'https://maps.google.evil/x',
      'https://maps.google.com.evil.com/x',
      'https://www.google.com.evil/maps',
      'https://google.evil/maps',
      'https://evilgoogle.com/maps',
      'https://goo.gl.evil.com/maps',
      'https://google.com/mapsx',
      `https://maps.app.goo.gl/${'a'.repeat(ADDRESS_MAX)}`,
    ]) {
      expect(mapUrlIsValid(url), url).toBe(false);
    }
  });
});

describe('a customer’s addresses', () => {
  const link = 'https://maps.app.goo.gl/abc';
  const place = (n: number) => ({ id: demoId(n), address: `Số ${n}` });

  it('is the main address first, with its link, then the book, a malformed entry skipped', () => {
    expect(customerPlaces({ extra: {} })).toEqual([]);
    expect(customerPlaces({ extra: { address: '   ' } })).toEqual([]);
    expect(customerPlaces({ extra: { address: ' 12 Nguyễn Trãi ', mapUrl: link } })).toEqual([
      { address: '12 Nguyễn Trãi', mapUrl: link },
    ]);
    expect(customerPlaces({ extra: { address: 'A', mapUrl: '' } })).toEqual([{ address: 'A' }]);
    expect(customerPlaces({ extra: { address: 'A', mapUrl: 7 } })).toEqual([{ address: 'A' }]);
    expect(customerPlaces({ extra: { address: 7 } })).toEqual([]);
    const book = [place(1), { id: demoId(2), address: '' }, 'text', { ...place(3), mapUrl: link }];
    expect(customerPlaces({ extra: { address: 'A', addresses: book } })).toEqual([
      { address: 'A' },
      place(1),
      { ...place(3), mapUrl: link },
    ]);
    expect(customerPlaces({ extra: { addresses: 'not a list' } })).toEqual([]);
  });

  it('holds at most ten of the book besides the main one', () => {
    const book = Array.from({ length: ADDRESSES_MAX + 3 }, (_, i) => place(i + 1));
    expect(customerPlaces({ extra: { address: 'A', addresses: book } })).toHaveLength(
      ADDRESSES_MAX + 1,
    );
  });

  it('the usual one is the entry of the book the customer names, none where nothing is named or nothing is found', () => {
    const addresses = [place(1), place(2), { id: demoId(3), address: '' }];
    const usual = (usualPlace: unknown) =>
      usualPlaceOf({ extra: { address: 'A', addresses, usualPlace } });
    expect(usual(demoId(2))).toEqual(place(2));
    // none chosen, an id that finds none, a malformed address and a value that is no id
    for (const value of [undefined, demoId(9), demoId(3), 7, null]) {
      expect(usual(value), String(value)).toBeUndefined();
    }
    expect(usualPlaceOf({ extra: {} })).toBeUndefined();
  });

  it('reads an address of the book as an id, an address of at most 500 letters and a link that is a Maps link', () => {
    expect(deliveryPlaceSchema.safeParse(place(1)).success).toBe(true);
    expect(deliveryPlaceSchema.safeParse({ ...place(1), mapUrl: link }).success).toBe(true);
    expect(
      deliveryPlaceSchema.safeParse({ ...place(1), mapUrl: 'https://example.com' }).success,
    ).toBe(false);
    expect(
      deliveryPlaceSchema.safeParse({ ...place(1), address: 'x'.repeat(ADDRESS_MAX + 1) }).success,
    ).toBe(false);
    expect(deliveryPlaceSchema.safeParse({ address: 'A' }).success).toBe(false);
  });
});
