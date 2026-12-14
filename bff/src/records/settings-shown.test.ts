import { type CStorageClient, recordKeys } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { tenantStorage } from './records';
import { readSettingsShown, writeSettingsShown } from './settings-shown';

const TENANT = newId();
const key = recordKeys.tenant(TENANT).settingsShown;
const SHOWN = { branding: true, languages: false, staff: true };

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

describe('The groups shown, as a record', () => {
  it('reads a record with its tag, none as null, and writes it over the tag given', async () => {
    const { storage, writes } = records({ [key]: SHOWN });
    expect(await readSettingsShown(storage)).toEqual({ shown: SHOWN, tag: `t-${key}` });
    expect(await readSettingsShown(records({}).storage)).toBeNull();
    expect(await writeSettingsShown(storage, SHOWN, 'old')).toEqual({ tag: 'new' });
    expect(writes).toEqual([{ key, data: SHOWN, tag: 'old' }]);
  });

  it('keeps a group this version does not know, and reads one a later release made of another kind of word', async () => {
    const later = { ...SHOWN, billing: true };
    expect(await readSettingsShown(records({ [key]: later }).storage)).toEqual({
      shown: later,
      tag: `t-${key}`,
    });
  });

  it('is a fault when the record does not parse, a group it lacks included', async () => {
    for (const bad of [{ ...SHOWN, branding: 'yes' }, { staff: false }]) {
      const { storage } = records({ [key]: bad });
      await expect(readSettingsShown(storage)).rejects.toThrow('the groups shown do not parse');
    }
  });
});
