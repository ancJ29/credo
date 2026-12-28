import {
  type CStorageClient,
  DEFAULT_LINE,
  flowOfLine,
  recordKeys,
  startingConfig,
  withoutGoods,
} from '@credo/shared';
import { DEMO_OWN_LINE } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { newId } from '../ids';
import { readFlow, readLineHeld, readLinePart, writeLine } from './flow';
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

describe('A company’s line of steps, as a part of the settings record', () => {
  it('own-statuses#9: reads the part whole with its version, and the default with none for a company that saved none', async () => {
    const saved = records({ [key]: { line: part(DEMO_OWN_LINE) } });
    expect(await readLinePart(saved.storage)).toEqual({ line: DEMO_OWN_LINE, version: 'V1' });
    expect(await readFlow(saved.storage)).toEqual(flowOfLine(DEMO_OWN_LINE));
    for (const none of [{}, { [key]: {} }]) {
      expect(await readLinePart(records(none).storage)).toEqual({
        line: DEFAULT_LINE,
        version: null,
      });
    }
  });

  it('never reads the old part `flow`: a company holding it alone runs the default', async () => {
    const { storage } = records({ [key]: { flow: part({ kinds: 'x' }) } });

    expect(await readFlow(storage)).toEqual(flowOfLine(DEFAULT_LINE));
    expect(await readLineHeld(storage)).toEqual({ line: DEFAULT_LINE, version: null });
  });

  it('stock-steps#1: a press runs without goods while the company keeps no stock, and with them when it keeps it, chose none or holds no settings; the line read for its page stays whole', async () => {
    const whole = flowOfLine(DEMO_OWN_LINE);
    const held = (config: unknown) =>
      records({ [key]: { line: part(DEMO_OWN_LINE), config: part(config) } }).storage;
    const off = held({ ...startingConfig('Acme'), stock: false });
    expect(await readFlow(off)).toEqual(withoutGoods(whole));
    expect((await readFlow(off)).kinds.order).not.toHaveProperty('goods');
    expect((await readLinePart(off)).line).toEqual(DEMO_OWN_LINE);
    for (const config of [{ ...startingConfig('Acme'), stock: true }, startingConfig('Acme')]) {
      expect(await readFlow(held(config))).toEqual(whole);
    }
    expect(await readFlow(records({ [key]: { line: part(DEMO_OWN_LINE) } }).storage)).toEqual(
      whole,
    );
  });

  it('own-statuses#9: writes the whole line over the version given, and nothing over another', async () => {
    const { storage, writes } = records({ [key]: { line: part(DEFAULT_LINE) } });
    expect(await writeLine(storage, DEMO_OWN_LINE, 'old')).toBe('moved');
    expect(writes).toEqual([]);
    const saved = await writeLine(storage, DEMO_OWN_LINE, 'V1');
    expect(saved).toEqual({ version: expect.any(String) as string });
    expect(writes).toEqual([
      {
        key,
        data: { line: { v: (saved as { version: string }).version, record: DEMO_OWN_LINE } },
        tag: `t-${key}`,
      },
    ]);
  });

  it('own-statuses#9: is a fault naming the part when the part does not parse or the check refuses it, never the default', async () => {
    for (const [bad, fault] of [
      [{ steps: 'x' }, 'the line of steps does not parse'],
      [
        { steps: [], stock: { hold: 'packed', out: 'delivered' } },
        'the line of steps is refused: hold',
      ],
    ] as const) {
      const { storage } = records({ [key]: { line: part(bad) } });
      await expect(readLinePart(storage)).rejects.toThrow(fault);
    }
  });

  it('own-statuses#9: judges what is stored by its meaning: a field this version does not know is kept and the line runs', async () => {
    const later = { ...DEMO_OWN_LINE, later: 'a field a later version adds' };
    const { storage } = records({ [key]: { line: part(later) } });

    expect(await readFlow(storage)).toEqual(flowOfLine(DEMO_OWN_LINE));
    expect(await readLineHeld(storage)).toEqual({ line: later, version: 'V1' });
  });

  it('own-statuses#9: gives the line held as it is where the check refuses it, with its problem, and the default where none is held', async () => {
    const refused = { steps: [], stock: { hold: null, out: 'left' } };
    const { storage } = records({ [key]: { line: part(refused) } });

    expect(await readLineHeld(storage)).toEqual({
      line: refused,
      version: 'V1',
      problem: 'out at left',
    });
    expect(await readLineHeld(records({}).storage)).toEqual({ line: DEFAULT_LINE, version: null });
  });
});
