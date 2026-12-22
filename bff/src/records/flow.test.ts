import {
  type CStorageClient,
  DEFAULT_FLOW,
  recordKeys,
  startingConfig,
  withoutGoods,
} from '@credo/shared';
import { DEMO_OWN_STATUSES } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { readFlow, readFlowHeld, readFlowPart, writeFlow } from './flow';
import { tenantStorage } from './records';

const TENANT = newId();
const key = recordKeys.tenant(TENANT).settings;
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

describe('A company’s statuses and rules, as a part of the settings record', () => {
  it('own-statuses#9: reads the part whole with its version, and the default with none for a company that saved none', async () => {
    const saved = records({ [key]: { flow: part(DEMO_OWN_STATUSES) } });
    expect(await readFlowPart(saved.storage)).toEqual({ flow: DEMO_OWN_STATUSES, version: 'V1' });
    expect(await readFlow(saved.storage)).toEqual(DEMO_OWN_STATUSES);
    for (const none of [{}, { [key]: {} }]) {
      expect(await readFlowPart(records(none).storage)).toEqual({
        flow: DEFAULT_FLOW,
        version: null,
      });
    }
  });

  it('stock-steps#1: a press runs under the statuses without their goods while the company keeps no stock, and under them whole when it keeps it, chose none or holds no settings; the part read for its page stays whole', async () => {
    const held = (config: unknown) =>
      records({ [key]: { flow: part(DEMO_OWN_STATUSES), config: part(config) } }).storage;
    const off = held({ ...startingConfig('Acme'), stock: false });
    expect(await readFlow(off)).toEqual(withoutGoods(DEMO_OWN_STATUSES));
    expect((await readFlow(off)).kinds.order).not.toHaveProperty('goods');
    expect((await readFlowPart(off)).flow).toEqual(DEMO_OWN_STATUSES);
    expect((await readFlowHeld(off)).flow).toEqual(DEMO_OWN_STATUSES);
    for (const config of [{ ...startingConfig('Acme'), stock: true }, startingConfig('Acme')]) {
      expect(await readFlow(held(config))).toEqual(DEMO_OWN_STATUSES);
    }
    expect(await readFlow(records({ [key]: { flow: part(DEMO_OWN_STATUSES) } }).storage)).toEqual(
      DEMO_OWN_STATUSES,
    );
  });

  it('own-statuses#9: writes the whole config over the version given, and nothing over another', async () => {
    const { storage, writes } = records({ [key]: { flow: part(DEFAULT_FLOW) } });
    expect(await writeFlow(storage, DEMO_OWN_STATUSES, 'old')).toBe('moved');
    expect(writes).toEqual([]);
    const saved = await writeFlow(storage, DEMO_OWN_STATUSES, 'V1');
    expect(saved).toEqual({ version: expect.any(String) as string });
    expect(writes).toEqual([
      {
        key,
        data: { flow: { v: (saved as { version: string }).version, record: DEMO_OWN_STATUSES } },
        tag: `t-${key}`,
      },
    ]);
  });

  it('own-statuses#9: is a fault naming the part when the part does not parse or the check refuses it, never the default', async () => {
    const loop = {
      ...DEFAULT_FLOW,
      rules: [
        ...DEFAULT_FLOW.rules,
        {
          key: 'x',
          when: { kind: 'order', status: 'nope' },
          then: { link: 'request', status: 'waiting' },
        },
      ],
    };
    for (const [bad, fault] of [
      [{ kinds: 'x', rules: [] }, 'the statuses and rules do not parse'],
      [loop, 'the statuses and rules are refused: unknown-status'],
    ] as const) {
      const { storage } = records({ [key]: { flow: part(bad) } });
      await expect(readFlowPart(storage)).rejects.toThrow(fault);
    }
  });

  it('own-statuses#9: judges what is stored by its meaning: a field this version does not know is kept and the config runs', async () => {
    const later = { ...DEMO_OWN_STATUSES, later: 'a field a later version adds' };
    const { storage } = records({ [key]: { flow: part(later) } });

    expect(await readFlow(storage)).toEqual(later);
    expect(await readFlowHeld(storage)).toEqual({ flow: later, version: 'V1' });
  });

  it('own-statuses#9: gives the config held as it is where the check refuses it, with its problem, and the default where none is held', async () => {
    const refused = { kinds: {}, rules: [] };
    const { storage } = records({ [key]: { flow: part(refused) } });

    expect(await readFlowHeld(storage)).toEqual({
      flow: refused,
      version: 'V1',
      problem: expect.stringContaining('unentered') as string,
    });
    expect(await readFlowHeld(records({}).storage)).toEqual({ flow: DEFAULT_FLOW, version: null });
  });
});
