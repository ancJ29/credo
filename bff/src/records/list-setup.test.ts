import { recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { DEMO_OWN_LINE } from '@credo/shared/demo';
import { putPart } from '../../tests/settings';
import { HttpError } from '../errors';
import { newId } from '../ids';
import { readListFields, readListSetup, saveListSetup } from './list-setup';
import { tenantStorage } from './records';

const field = (key: string) => ({
  key,
  label: { vi: key, en: key },
  kind: 'text' as const,
  options: [],
  inList: false,
});

describe('A list’s setup, as a part of the settings record', () => {
  it('reads none as no field at no version, and a stored part with its version', async () => {
    const { storage: store } = memoryStorage();
    const id = newId();
    const storage = tenantStorage(store, id);
    expect(await readListSetup(storage, 'customers')).toEqual({
      setup: { customFields: [] },
      version: '',
    });
    const v = await putPart(store, id, 'customer-setup', { customFields: [field('a')] });
    expect(await readListSetup(storage, 'customers')).toEqual({
      setup: { customFields: [field('a')] },
      version: v,
    });
  });

  it('keeps each list in a part of its own, and reads both lists’ fields from one read of the record', async () => {
    const { storage: store } = memoryStorage();
    const id = newId();
    const storage = tenantStorage(store, id);
    expect(await readListFields(storage)).toEqual({ customers: [], products: [] });

    await putPart(store, id, 'product-setup', { customFields: [field('p')] });
    expect(await readListSetup(storage, 'customers')).toMatchObject({ version: '' });
    expect(await readListSetup(storage, 'products')).toMatchObject({
      setup: { customFields: [field('p')] },
    });
    await putPart(store, id, 'customer-setup', { customFields: [field('c')] });
    expect(await readListFields(storage)).toEqual({
      customers: [field('c')],
      products: [field('p')],
    });
  });

  it('carries the orders’ fields only where there is one, so a company with none reads what it did', async () => {
    const { storage: store } = memoryStorage();
    const id = newId();
    const storage = tenantStorage(store, id);
    await putPart(store, id, 'order-fields', { customFields: [] });
    expect(await readListFields(storage)).not.toHaveProperty('orders');
    await putPart(store, id, 'order-fields', { customFields: [field('o')] });
    expect(await readListFields(storage)).toMatchObject({ orders: [field('o')] });
    expect(await readListFields(storage)).not.toHaveProperty('deliveries');
    await putPart(store, id, 'delivery-fields', { customFields: [field('d')] });
    expect(await readListFields(storage)).toMatchObject({ deliveries: [field('d')] });
  });

  it('own-statuses#9: carries the company’s statuses and rules where it has saved some, none for a company that saved none, and refuses a part the check refuses', async () => {
    const { storage: store } = memoryStorage();
    const id = newId();
    const storage = tenantStorage(store, id);
    expect(await readListFields(storage)).not.toHaveProperty('line');
    await putPart(store, id, 'line', DEMO_OWN_LINE);
    expect(await readListFields(storage)).toMatchObject({ line: DEMO_OWN_LINE });
    await putPart(store, id, 'line', { steps: 'none' });
    await expect(readListFields(storage)).rejects.toThrow('the line of steps does not parse');
  });

  it('answers a conflict holding the setup now where the part moved between the read and the write', async () => {
    const { storage: store } = memoryStorage();
    const id = newId();
    const v = await putPart(store, id, 'customer-setup', { customFields: [field('a')] });
    let first = true;
    const storage = tenantStorage(
      {
        ...store,
        getRecord: async (key) => {
          const read = await store.getRecord(key);
          // another save lands once this one has read the part
          if (first && key === recordKeys.tenant(id).settings) {
            first = false;
            await putPart(store, id, 'customer-setup', { customFields: [field('b')] });
          }
          return read;
        },
      },
      id,
    );

    const refused = await saveListSetup(storage, 'customers', {
      setup: { customFields: [field('c')] },
      version: v,
    }).catch((error: unknown) => error);

    expect(refused).toBeInstanceOf(HttpError);
    expect(refused).toMatchObject({
      status: 409,
      extra: { current: { setup: { customFields: [field('b')] } } },
    });
  });
});
