import { type CStorageClient, recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { tenantStorage } from './records';
import { readSettingsShown, writeSettingsShown } from './settings-shown';

const TENANT = newId();
const key = recordKeys.tenant(TENANT).settings;
const SHOWN = {
  branding: true,
  languages: false,
  staff: true,
  customers: true,
  orders: false,
  deliveries: true,
  reconcile: true,
  products: true,
  prices: false,
  stock: false,
  flow: true,
};
const part = (record: unknown) => ({ v: 'V1', record });

/** A store holding `held`, each record at the tag `t-<key>`, and the writes it was sent. */
function records(held: Record<string, unknown>) {
  const writes: { key: string; data: unknown; tag: string | null }[] = [];
  const storage = {
    getRecord: (k: string) => Promise.resolve(k in held ? { data: held[k], tag: `t-${k}` } : null),
    putRecord: (k: string, data: unknown, tag: string | null) => {
      writes.push({ key: k, data, tag });
      return Promise.resolve({ tag: 'new' });
    },
  } as unknown as CStorageClient;
  return { storage: tenantStorage(storage, TENANT), writes };
}

describe('The groups shown, as a part of the settings record', () => {
  it('reads the part with its version, none as null, and writes it over the version given', async () => {
    const { storage, writes } = records({ [key]: { 'settings-shown': part(SHOWN) } });
    expect(await readSettingsShown(storage)).toEqual({ shown: SHOWN, version: 'V1' });
    expect(await readSettingsShown(records({}).storage)).toBeNull();
    expect(await readSettingsShown(records({ [key]: {} }).storage)).toBeNull();
    expect(await writeSettingsShown(storage, SHOWN, 'old')).toBe('moved');
    expect(writes).toEqual([]);
    const saved = await writeSettingsShown(storage, SHOWN, 'V1');
    expect(saved).toEqual({ version: expect.any(String) as string });
    expect(writes).toEqual([
      {
        key,
        data: { 'settings-shown': { v: (saved as { version: string }).version, record: SHOWN } },
        tag: `t-${key}`,
      },
    ]);
  });

  it('keeps a group this version does not know, and reads one a later release made of another kind of word', async () => {
    const later = { ...SHOWN, billing: true };
    expect(
      await readSettingsShown(records({ [key]: { 'settings-shown': part(later) } }).storage),
    ).toEqual({ shown: later, version: 'V1' });
  });

  it('is a fault when the part does not parse, naming the part', async () => {
    for (const bad of [{ ...SHOWN, branding: 'yes' }, 'staff']) {
      const { storage } = records({ [key]: { 'settings-shown': part(bad) } });
      await expect(readSettingsShown(storage)).rejects.toThrow('the groups shown do not parse');
    }
  });

  it('reads a section the part does not name as closed', async () => {
    const { storage } = records({ [key]: { 'settings-shown': part({ staff: true }) } });
    expect((await readSettingsShown(storage))?.shown).toEqual({
      ...Object.fromEntries(Object.keys(SHOWN).map((group) => [group, false])),
      staff: true,
    });
  });
});
