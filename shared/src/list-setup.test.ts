import { describe, expect, it } from 'vitest';
import {
  listFieldsCopySchema,
  listFieldsDataSchema,
  listSetupDocSchema,
  listSetupSchema,
  NO_LIST_SETUP,
  saveListSetupRequestSchema,
  SETUP_LISTS,
} from './list-setup';
import {
  clientDeliveryFieldsRoute,
  clientOrderFieldsRoute,
  copiesRequestSchema,
  deliveryRoutes,
  LIST_COPIES,
  orderRoutes,
  ROUTES,
} from './wire';

const TAG = '01JABCDEFGHJKMNPQRSTVWXYZ0';
const group = {
  key: 'group',
  label: { vi: 'Nhóm khách hàng', en: 'Customer group' },
  kind: 'choice',
  options: [{ value: 'dealer', label: { vi: 'Đại lý', en: 'Dealer' } }],
  inList: true,
};
const taxCode = { key: 'taxCode', label: { vi: 'Mã số thuế', en: 'Tax code' }, kind: 'text' };

describe('The setup of a list’s own fields', () => {
  it('holds fields checked as staff’s are, each key once, and nothing besides', () => {
    expect(listSetupSchema.parse({ customFields: [group, taxCode] }).customFields).toHaveLength(2);
    expect(listSetupSchema.safeParse({ customFields: [group, group] }).success).toBe(false);
    expect(listSetupSchema.safeParse({ customFields: [{ ...taxCode, key: 'note' }] }).success).toBe(
      false,
    );
    expect(listSetupSchema.safeParse({ customFields: [{ ...group, options: [] }] }).success).toBe(
      false,
    );
    expect(listSetupSchema.safeParse({ customFields: [], extra: {} }).success).toBe(false);
    expect(listSetupSchema.safeParse({}).success).toBe(false);
    expect(NO_LIST_SETUP).toEqual({ customFields: [] });
  });

  it('refuses a key that a customer’s built-in boxes or a person’s date already hold', () => {
    for (const key of ['phone', 'address', 'note', 'birthDate', 'isDeleted', 'constructor']) {
      expect(listSetupSchema.safeParse({ customFields: [{ ...taxCode, key }] }).success).toBe(
        false,
      );
    }
  });

  it('is served with the tag it was read at, and a save names that tag or none', () => {
    expect(listSetupDocSchema.safeParse({ setup: NO_LIST_SETUP, version: '' }).success).toBe(true);
    const save = (version: unknown) =>
      saveListSetupRequestSchema.safeParse({ setup: NO_LIST_SETUP, version }).success;
    expect(save(TAG)).toBe(true);
    expect(save('')).toBe(true);
    expect(save('v1')).toBe(false);
    expect(save(null)).toBe(false);
    expect(
      saveListSetupRequestSchema.safeParse({ setup: NO_LIST_SETUP, version: '', id: 1 }).success,
    ).toBe(false);
  });

  it('is the root’s route', () => {
    expect(ROUTES.customerSetup).toBe('/api/customer-setup');
    expect(ROUTES.productSetup).toBe('/api/product-setup');
    expect(ROUTES.orderFields).toBe('/api/order-fields');
    expect(ROUTES.deliveryFields).toBe('/api/delivery-fields');
    expect(clientOrderFieldsRoute('a')).toBe('/api/operator/clients/a/order-fields');
    expect(clientDeliveryFieldsRoute('a')).toBe('/api/operator/clients/a/delivery-fields');
    expect(orderRoutes.fields('o')).toBe('/api/orders/o/fields');
    expect(deliveryRoutes.fields('d')).toBe('/api/deliveries/d/fields');
    expect([...SETUP_LISTS]).toEqual(['customers', 'products', 'orders', 'deliveries']);
  });
});

describe('The copy of every list’s own fields', () => {
  it('is named among the copies a device may hold, and is none of the lists kept by day', () => {
    expect(LIST_COPIES).toContain('list-fields');
    expect(copiesRequestSchema.safeParse({ held: { 'list-fields': TAG } }).success).toBe(true);
    expect(copiesRequestSchema.safeParse({ held: { 'list-fields/2026-12-14': TAG } }).success).toBe(
      false,
    );
  });

  it('holds the fields of each list, and is read back tolerantly', () => {
    const data = { customers: [group], products: [] };
    expect(listFieldsDataSchema.safeParse(data).success).toBe(true);
    expect(listFieldsDataSchema.safeParse({ customers: [group] }).success).toBe(false);
    expect(
      listFieldsDataSchema.safeParse({ customers: [group, group], products: [] }).success,
    ).toBe(false);
    expect(
      listFieldsDataSchema.safeParse({ customers: [], products: [taxCode, taxCode] }).success,
    ).toBe(false);
    const reply = { changed: true, version: TAG, data };
    expect(listFieldsCopySchema.parse(reply)).toEqual({
      ...reply,
      data: { customers: [{ ...group }], products: [] },
    });
    // A field of another version, and a key a later version limits, are kept as stored.
    const later = {
      customers: [{ ...taxCode, key: 'note', options: [], inList: false, more: 1 }],
      products: [],
      more: 2,
    };
    expect(
      listFieldsCopySchema.safeParse({ changed: true, version: TAG, data: later }).success,
    ).toBe(true);
    expect(listFieldsCopySchema.safeParse({ changed: false, version: TAG }).success).toBe(true);
    expect(listFieldsCopySchema.safeParse({ changed: true, version: '', data }).success).toBe(true);
  });
});
