import { CStorageError, type CStorageClient } from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { tenantStorage } from './records';
import { newSettings, readSettings, writePart } from './settings';

const TENANT = newId();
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
const METHODS = { code: true, email: false, qr: true, passkey: false };

/** One record in a store that moves its tag at each write; `beforeWrite` may change the record
 * between a read and the write that follows, as another save would. */
function store(
  first: unknown,
  beforeWrite: (n: number, set: (data: unknown) => void) => void = () => {},
) {
  let data: unknown = first;
  let tag = 0;
  let writes = 0;
  const set = (next: unknown) => {
    data = next;
    tag += 1;
  };
  const client = {
    getRecord: (k: string) =>
      Promise.resolve(data === undefined ? null : { key: k, data, tag: `t${tag}` }),
    putRecord: (_k: string, next: unknown, ifTag: string | null) => {
      beforeWrite(writes++, set);
      if ((data === undefined ? null : `t${tag}`) !== ifTag) return Promise.resolve('moved');
      set(next);
      return Promise.resolve({ tag: `t${tag}` });
    },
  } as unknown as CStorageClient;
  return { storage: tenantStorage(client, TENANT), now: () => data, writes: () => writes };
}

describe('The settings record', () => {
  it('is one read, null where there is none; a part not there is null, a record that is no object a fault', async () => {
    expect(await readSettings(store(undefined).storage)).toBeNull();
    const read = await readSettings(store({}).storage);
    expect(read?.part('config')).toBeNull();
    await expect(readSettings(store([]).storage)).rejects.toThrow(
      'the settings record does not parse',
    );
  });

  it('checks the part asked for alone, naming it and never the key', async () => {
    const read = await readSettings(
      store({
        'settings-shown': { v: 'V1', record: { branding: 'yes' } },
        'signin-methods': { v: 'V2', record: METHODS },
        'staff-switches': { record: {} },
        'staff-setup': 'text',
      }).storage,
    );
    expect(read?.part('signin-methods')).toEqual({ v: 'V2', record: METHODS });
    expect(() => read?.part('settings-shown')).toThrow('the groups shown do not parse');
    expect(() => read?.part('staff-switches')).toThrow('the staff switches do not parse');
    expect(() => read?.part('staff-setup')).toThrow('the staff setup record does not parse');
  });

  it('is made with every part it starts with at a version of its own', () => {
    const made = newSettings({ 'settings-shown': SHOWN, 'signin-methods': METHODS }) as Record<
      string,
      { v: string; record: unknown }
    >;
    expect(Object.keys(made)).toEqual(['settings-shown', 'signin-methods']);
    expect(made['settings-shown'].record).toEqual(SHOWN);
    expect(made['settings-shown'].v).not.toBe(made['signin-methods'].v);
  });
});

describe('A write of one part', () => {
  it('is moved where the company has no record, over no version or any, and writes nothing', async () => {
    const { storage, now, writes } = store(undefined);
    expect(await writePart(storage, 'settings-shown', SHOWN, null)).toBe('moved');
    expect(await writePart(storage, 'settings-shown', SHOWN, 'V1')).toBe('moved');
    expect(now()).toBeUndefined();
    expect(writes()).toBe(0);
  });

  it('writes a part the record lacks over no version, and refuses a version for it', async () => {
    const { storage, now } = store({ config: { v: 'C1', record: {} } });
    expect(await writePart(storage, 'settings-shown', SHOWN, 'V1')).toBe('moved');
    const saved = await writePart(storage, 'settings-shown', SHOWN, null);
    expect(now()).toEqual({
      config: { v: 'C1', record: {} },
      'settings-shown': { v: (saved as { version: string }).version, record: SHOWN },
    });
    expect(await writePart(storage, 'settings-shown', SHOWN, null)).toBe('moved');
  });

  it('is moved where the part is no longer at the version the page read, or holds none readable', async () => {
    const held = { 'settings-shown': { v: 'V1', record: SHOWN }, config: 'broken' };
    const { storage, writes } = store(held);
    expect(await writePart(storage, 'settings-shown', SHOWN, 'V0')).toBe('moved');
    expect(await writePart(storage, 'settings-shown', SHOWN, null)).toBe('moved');
    expect(await writePart(storage, 'config', {} as never, null)).toBe('moved');
    expect(writes()).toBe(0);
  });

  it('carries a broken part and one this version does not know through, as read, replacing its own part alone', async () => {
    const held = {
      config: { v: 'C1', record: 'not a config', extra: 1 },
      'staff-setup': 7,
      'a-later-part': { v: 'L1', record: { anything: true } },
      'settings-shown': { v: 'V1', record: SHOWN, kept: 'yes' },
    };
    const { storage, now } = store(held);
    const saved = (await writePart(
      storage,
      'settings-shown',
      { ...SHOWN, staff: false },
      'V1',
    )) as {
      version: string;
    };
    expect(now()).toEqual({
      ...held,
      'settings-shown': { v: saved.version, record: { ...SHOWN, staff: false }, kept: 'yes' },
    });
  });

  it('keeps both where another part is saved between the read and the write', async () => {
    const { storage, now, writes } = store(
      { 'settings-shown': { v: 'V1', record: SHOWN } },
      (n, set) => {
        if (n === 0) {
          set({
            'settings-shown': { v: 'V1', record: SHOWN },
            'signin-methods': { v: 'M1', record: METHODS },
          });
        }
      },
    );
    const saved = (await writePart(
      storage,
      'settings-shown',
      { ...SHOWN, staff: false },
      'V1',
    )) as {
      version: string;
    };
    expect(writes()).toBe(2);
    expect(now()).toEqual({
      'settings-shown': { v: saved.version, record: { ...SHOWN, staff: false } },
      'signin-methods': { v: 'M1', record: METHODS },
    });
  });

  it('is moved, not retried, where the part itself was saved in between', async () => {
    const { storage } = store({ 'settings-shown': { v: 'V1', record: SHOWN } }, (n, set) => {
      if (n === 0) set({ 'settings-shown': { v: 'V2', record: SHOWN } });
    });
    expect(await writePart(storage, 'settings-shown', SHOWN, 'V1')).toBe('moved');
  });

  it('is a fault after three lost tags, naming no key', async () => {
    const { storage, writes } = store({}, (_n, set) => set({}));
    const failure = await writePart(storage, 'config', {} as never, null).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(CStorageError);
    expect(failure).toMatchObject({
      status: 412,
      message: 'the settings moved on each of 3 tries',
    });
    expect(writes()).toBe(3);
  });
});
