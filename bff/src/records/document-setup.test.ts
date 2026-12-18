import { NO_DOCUMENT_SETUPS, recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../../tests/memory-storage';
import { putPart } from '../../tests/settings';
import { HttpError } from '../errors';
import { newId } from '../ids';
import { readDocumentSetup, readDocumentSetups, saveDocumentSetup } from './document-setup';
import { tenantStorage } from './records';

describe('The code format of an order and of a request, as a part of the settings record each', () => {
  it('reads none as the default at no version, and both kinds from one read', async () => {
    const { storage: store } = memoryStorage();
    const id = newId();
    const storage = tenantStorage(store, id);
    expect(await readDocumentSetup(storage, 'orders')).toEqual({
      setup: NO_DOCUMENT_SETUPS.orders,
      version: '',
    });
    expect(await readDocumentSetups(storage)).toEqual(NO_DOCUMENT_SETUPS);

    const setup = { numbering: { prefix: 'SO-', digits: 4 } };
    const v = await putPart(store, id, 'order-setup', setup);
    expect(await readDocumentSetup(storage, 'orders')).toEqual({ setup, version: v });
    expect(await readDocumentSetup(storage, 'deliveries')).toMatchObject({ version: '' });
    expect(await readDocumentSetups(storage)).toEqual({
      orders: setup,
      deliveries: NO_DOCUMENT_SETUPS.deliveries,
    });
  });

  it('answers a conflict holding the setup now where the part moved between the read and the write', async () => {
    const { storage: store } = memoryStorage();
    const id = newId();
    const v = await putPart(store, id, 'order-setup', { numbering: { prefix: 'SO-', digits: 3 } });
    let first = true;
    const storage = tenantStorage(
      {
        ...store,
        getRecord: async (key) => {
          const read = await store.getRecord(key);
          // another save lands once this one has read the part
          if (first && key === recordKeys.tenant(id).settings) {
            first = false;
            await putPart(store, id, 'order-setup', { numbering: { prefix: 'SP-', digits: 3 } });
          }
          return read;
        },
      },
      id,
    );

    const refused = await saveDocumentSetup(storage, 'orders', {
      setup: { numbering: { prefix: 'SQ-', digits: 3 } },
      version: v,
    }).catch((error: unknown) => error);

    expect(refused).toBeInstanceOf(HttpError);
    expect(refused).toMatchObject({
      status: 409,
      extra: { current: { setup: { numbering: { prefix: 'SP-' } } } },
    });
  });
});
