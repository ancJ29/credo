import { describe, expect, it } from 'vitest';
import {
  DEMO_CUSTOMER_IMPORT_ROWS,
  DEMO_CUSTOMERS,
  DEMO_PRODUCT_IMPORT_ROWS,
  DEMO_PRODUCTS,
} from './demo';
import {
  addCustomerRequestSchema,
  addProductRequestSchema,
  CUSTOMER_NUMBERING,
  customerDocSchema,
  importCustomerRowSchema,
  importProductRowSchema,
  PRODUCT_NUMBERING,
  customerListReplySchema,
  customersCopySchema,
  customerSchema,
  importCustomersReplySchema,
  importProductsReplySchema,
  PRICE_MAX,
  priceSchema,
  productDocSchema,
  productListReplySchema,
  productsCopySchema,
  productSchema,
  saveCustomerRequestSchema,
  saveProductRequestSchema,
  UNIT_MAX,
} from './lists';
import { recordKeys } from './records';
import { copyRoute, listImportRoute, ROUTES } from './wire';

const id = '00000000-0000-4000-8000-000000000001';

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
      { ...customer, id: 'not-a-uuid' },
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

  it('A list’s reply holds its records under their own name', () => {
    expect(customerListReplySchema.safeParse({ customers: DEMO_CUSTOMERS }).success).toBe(true);
    expect(productListReplySchema.safeParse({ products: DEMO_PRODUCTS }).success).toBe(true);
    expect(productListReplySchema.safeParse({ customers: [] }).success).toBe(false);
  });
});

describe('the customer’s save', () => {
  it('A customer is read with its version, and saved over one: the name and `extra` only, the code and any other field refused', () => {
    expect(
      customerDocSchema.safeParse({ customer: DEMO_CUSTOMERS[0], version: 'c1' }).success,
    ).toBe(true);
    expect(customerDocSchema.safeParse({ customer: DEMO_CUSTOMERS[0] }).success).toBe(false);
    const tag = 'a'.repeat(64);
    const save = { version: tag, name: ' Một ', extra: { phone: '0900' } };
    expect(saveCustomerRequestSchema.safeParse(save).data).toEqual({ ...save, name: 'Một' });
    for (const bad of [
      { ...save, code: 'KH-2' },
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
  it('A product is read with its version, and saved over one: the name, unit, price, stock and `extra`, the code and any other field refused, and a price that is not whole and above zero', () => {
    expect(productDocSchema.safeParse({ product: DEMO_PRODUCTS[0], version: 'p1' }).success).toBe(
      true,
    );
    expect(productDocSchema.safeParse({ product: DEMO_PRODUCTS[0] }).success).toBe(false);
    const tag = 'a'.repeat(64);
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
    for (const bad of [
      { ...save, code: 'VT-2' },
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
    for (const missing of ['name', 'unit', 'price', 'stocked', 'extra'] as const) {
      const { [missing]: _left, ...rest } = product;
      expect(addProductRequestSchema.safeParse(rest).success, missing).toBe(false);
    }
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
    expect(addCustomerRequestSchema.safeParse({ ...customer, id }).success).toBe(false);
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
  it('Each list is a route, with its import under it, and each record a key of its own under the tenant’s, found by its prefix alone', () => {
    expect(ROUTES.customers).toBe('/api/customers');
    expect(ROUTES.products).toBe('/api/products');
    expect(listImportRoute('customers')).toBe('/api/customers/import');
    expect(listImportRoute('products')).toBe('/api/products/import');
    const tenant = recordKeys.tenant(id);
    expect(tenant.customer('c1')).toBe(`tenant.${id}.customer.c1`);
    expect(tenant.product('p1')).toBe(`tenant.${id}.product.p1`);
    expect(tenant.customer('c1').startsWith(tenant.customerPrefix)).toBe(true);
    expect(tenant.product('p1').startsWith(tenant.productPrefix)).toBe(true);
    // neither prefix finds the other's records, nor a person's
    expect(tenant.product('p1').startsWith(tenant.customerPrefix)).toBe(false);
    expect(tenant.customer('c1').startsWith(tenant.productPrefix)).toBe(false);
    expect(tenant.customer('c1').startsWith(tenant.employeePrefix)).toBe(false);
    expect(tenant.customer('c1').startsWith(tenant.all)).toBe(true);
  });
});

describe('the copies of the lists', () => {
  const version = 'a'.repeat(64);
  const customer = { id, code: 'KH-1', name: 'A', extra: {} };
  const product = {
    id,
    code: 'SP-1',
    name: 'B',
    unit: 'bao',
    price: 1000,
    stocked: true,
    extra: {},
  };

  it('Each list is one copy route, and its answer is no change or the records each with its version', () => {
    expect(copyRoute('customers')).toBe('/api/copies/customers');
    expect(copyRoute('products')).toBe('/api/copies/products');
    for (const [schema, list, record] of [
      [customersCopySchema, 'customers', { customer, version }],
      [productsCopySchema, 'products', { product, version }],
    ] as const) {
      expect(schema.safeParse({ changed: false, version }).success).toBe(true);
      expect(schema.safeParse({ changed: true, version, data: { [list]: [record] } }).success).toBe(
        true,
      );
      expect(schema.safeParse({ changed: true, version, data: { [list]: [{}] } }).success).toBe(
        false,
      );
      expect(schema.safeParse({ changed: true, version }).success).toBe(false);
    }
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
