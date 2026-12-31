import { memoryStorage } from '@credo/bff/tests/memory-storage';
import {
  type CStorageClient,
  recordKeys,
  scrambleJson,
  storedClientSchema,
  storedDeliveriesSchema,
  storedOrdersSchema,
  TUNNEL_TYPE,
  type TunnelRequest,
  unscrambleJson,
} from '@credo/shared';
import { describe, expect, it } from 'vitest';
import { type CloseSize, listsFor, runCloseMeasure } from './close-measure';

const SMALL: CloseSize = { days: 3, ordersADay: 4, notes: 5 };
const ENV = {
  C_STORAGE_URL: 'http://127.0.0.1:9',
  INTERNAL_ACCESS_KEY: 'internal-key-for-the-test',
  SERVICE_CODE: 'bff',
  SERVICE_ACCESS_KEY: 'service-key-for-the-test',
  APP_ORIGIN: 'https://app.example.test',
};
const NOW = Date.parse('2026-12-22T03:00:00Z');

type Reply = { status: number; text: string } | 'garbled';
/** The stand-in for the app's address: opens each sealed call, remembers it and answers as told. */
function standInApp(answers: { signIn?: Reply; close?: Reply } = {}) {
  const calls: TunnelRequest[] = [];
  const send: typeof fetch = async (_url, init) => {
    const call = (await unscrambleJson(Buffer.from(init?.body as Uint8Array))) as TunnelRequest;
    calls.push(call);
    const which = call.path.endsWith('/close') ? 'close' : 'signIn';
    const reply = answers[which] ?? {
      status: 200,
      text: which === 'signIn' ? JSON.stringify({ authId: 'auth-1' }) : '{"closed":true}',
    };
    if (reply === 'garbled') return new Response('not sealed', { status: 200 });
    const sealed = await scrambleJson(
      { status: reply.status, type: 'application/json', text: reply.text },
      new Uint8Array(16),
    );
    return new Response(sealed, { status: 200, headers: { 'content-type': TUNNEL_TYPE } });
  };
  return { send, calls };
}

async function run(
  options: {
    argv?: string[];
    env?: Record<string, string | undefined>;
    storage?: CStorageClient;
    app?: ReturnType<typeof standInApp>;
    interrupt?: AbortSignal;
  } = {},
) {
  const out: string[] = [];
  const err: string[] = [];
  const app = options.app ?? standInApp();
  const storage = options.storage ?? memoryStorage().storage;
  const status = await runCloseMeasure(
    options.argv ?? ['Measure-A', 'fjord'],
    options.env ?? ENV,
    {
      out: (line) => out.push(line),
      err: (line) => err.push(line),
      interrupt: options.interrupt ?? new AbortController().signal,
    },
    { size: SMALL, now: () => NOW, fetch: app.send, storage },
  );
  return { status, out, err, app, storage };
}

/** Every record the company holds under its prefix, by key. */
async function held(storage: CStorageClient) {
  const index = await storage.getRecord(recordKeys.client('measure-a'));
  const id = storedClientSchema.parse(index!.data).id;
  const all = await storage.listRecords(recordKeys.tenant(id).all);
  return { id, records: new Map(all.records.map(({ key, data }) => [key, data])) };
}

describe('pnpm close-measure', () => {
  it('fills the company with a list of orders a day and one list of notes, then presses the close once', async () => {
    const { status, out, err, app, storage } = await run();
    expect(err).toEqual([]);
    expect(status).toBe(0);
    const { id, records } = await held(storage);
    const own = recordKeys.tenant(id);
    const days = ['2026-12-20', '2026-12-21', '2026-12-22'];
    const orders = days.map((day) => storedOrdersSchema.parse(records.get(own.orders(day))));
    expect(orders.map((list) => list.records.length)).toEqual([4, 4, 4]);
    const notes = storedDeliveriesSchema.parse(records.get(own.deliveries('2026-12-22')));
    expect(notes.records).toHaveLength(5);
    // each note is the delivered request of an order that names it, and the notes' orders span the days
    const linked = orders.flatMap(({ records: docs }) =>
      docs.filter(({ record }) => record.request),
    );
    expect(linked.map(({ record }) => record.request!.id).sort()).toEqual(
      notes.records.map(({ record }) => record.id).sort(),
    );
    expect(
      orders.map(({ records: docs }) => docs.filter(({ record }) => record.request).length),
    ).toEqual([2, 2, 1]);
    expect(new Set(notes.records.map(({ record }) => record.order.day))).toEqual(new Set(days));
    // the close is pressed once, signed in as the root, naming every delivered note and the cash as the notes say
    expect(
      app.calls.map(
        ({ method, path }) => `${method} ${path.replace(/\/[A-Z0-9]{26}\//, '/<driver>/')}`,
      ),
    ).toEqual(['POST /api/auth/sign-in', 'POST /api/reconciliations/2026-12-22/<driver>/close']);
    const [signIn, close] = app.calls;
    expect(signIn.headers).toMatchObject({ 'x-client-code': 'measure-a' });
    expect(signIn.body).toMatchObject({ name: 'root' });
    expect(close.headers).toMatchObject({ 'x-auth-id': 'auth-1' });
    const body = close.body as { delivered: string[]; waiting: string[]; handedIn: number };
    expect(body.delivered.sort()).toEqual(notes.records.map(({ record }) => record.id).sort());
    expect(body.waiting).toEqual([]);
    expect(body.handedIn).toBe(notes.records.reduce((sum, { record }) => sum + record.total!, 0));
    // the lines it prints: a line a list, the close's time, the command that reads the REPORT line
    expect(out.filter((line) => line.includes(' written '))).toHaveLength(4);
    expect(out.some((line) => /close of 2026-12-22 for 5 notes.*ms, answered 200/.test(line))).toBe(
      true,
    );
    expect(out.at(-1)).toContain('--log-group-name /aws/lambda/credo-fjord-bff');
    expect(out.at(-1)).toContain('--filter-pattern REPORT');
  });

  it('refuses a code that names a company already, and writes nothing more', async () => {
    const first = await run();
    expect(first.status).toBe(0);
    const before = (await held(first.storage)).records.size;
    const again = await run({ storage: first.storage });
    expect(again.status).toBe(2);
    expect(again.err.join('\n')).toContain('names a company already');
    expect(again.app.calls).toEqual([]);
    expect((await held(first.storage)).records.size).toBe(before);
  });

  it('refuses a company that holds a record this run did not write, before it fills it', async () => {
    const { storage } = memoryStorage();
    const strange: CStorageClient = {
      ...storage,
      listRecords: async (prefix, after) => {
        const listed = await storage.listRecords(prefix, after);
        return {
          ...listed,
          records: [...listed.records, { key: `${prefix}stray`, data: {}, tag: 't' }],
        };
      },
    };
    const { status, err, app } = await run({ storage: strange });
    expect(status).toBe(2);
    expect(err.join('\n')).toContain('holds 1 records this run did not write');
    expect(app.calls).toEqual([]);
  });

  it('refuses a missing or a second code, a code that is not one, and a missing connection', async () => {
    for (const argv of [[], ['a-b'], ['a-b', 'No Env'], ['a-b', 'fjord', 'c'], ['x', 'fjord']]) {
      const { status, err } = await run({ argv });
      expect(status).toBe(2);
      expect(err.join('\n')).toContain('usage: close-measure <code>');
    }
    const lacking = await run({ env: { ...ENV, APP_ORIGIN: undefined } });
    expect(lacking.status).toBe(1);
    expect(lacking.err.join('\n')).toContain('APP_ORIGIN');
  });

  it('refuses more notes than orders to deliver', () => {
    expect(() =>
      listsFor('tenant', '2026-12-22', { days: 2, ordersADay: 2, notes: 5 }, NOW),
    ).toThrow('more notes than orders');
  });

  it('stops where a list was written by someone else meanwhile', async () => {
    const { storage } = memoryStorage();
    const moving: CStorageClient = {
      ...storage,
      putRecord: (key, data, ifTag) =>
        key.includes('.orders.') ? Promise.resolve('moved') : storage.putRecord(key, data, ifTag),
    };
    const { status, err, app } = await run({ storage: moving });
    expect(status).toBe(1);
    expect(err.join('\n')).toContain('was written by someone else meanwhile');
    expect(app.calls).toEqual([]);
  });

  it('stops where the run is interrupted, before it writes a list', async () => {
    const stopped = new AbortController();
    stopped.abort(new Error('a signal ended it'));
    const { status, err } = await run({ interrupt: stopped.signal });
    expect(status).toBe(1);
    expect(err.join('\n')).toContain('a signal ended it');
  });

  it('says a refused sign-in and an answer that does not open, and presses no close', async () => {
    const refused = await run({ app: standInApp({ signIn: { status: 401, text: '{}' } }) });
    expect(refused.status).toBe(1);
    expect(refused.err.join('\n')).toContain('the sign-in was refused: 401');
    const garbled = await run({ app: standInApp({ signIn: 'garbled' }) });
    expect(garbled.status).toBe(1);
    expect(garbled.err.join('\n')).toContain('the answer did not open');
    expect(garbled.app.calls).toHaveLength(1);
  });

  it('prints the time of a close the function refused, and ends red', async () => {
    const refused = await run({
      app: standInApp({ close: { status: 409, text: '{"conflict":1}' } }),
    });
    expect(refused.status).toBe(1);
    expect(refused.out.some((line) => /ms, answered 409/.test(line))).toBe(true);
    expect(refused.err.join('\n')).toContain('the close was not accepted: {"conflict":1}');
    const garbled = await run({ app: standInApp({ close: 'garbled' }) });
    expect(garbled.status).toBe(1);
    expect(garbled.out.some((line) => line.includes('the answer did not open'))).toBe(true);
    expect(garbled.err.join('\n')).toContain('no answer');
  });

  it('reaches c-storage by the environment where no stand-in is handed, and names the part that failed', async () => {
    const out: string[] = [];
    const err: string[] = [];
    const status = await runCloseMeasure(['measure-a', 'fjord'], ENV, {
      out: (line) => out.push(line),
      err: (line) => err.push(line),
      interrupt: new AbortController().signal,
    });
    expect(status).toBe(1);
    expect(out[0]).toContain('90 days of 200 orders, 200 delivered notes today');
    expect(err.join('\n')).toContain('stopped while making the company measure-a');
  });

  it('builds the full company within what one write and the function take', () => {
    const { lists, requests } = listsFor(
      'tenant',
      '2026-12-22',
      { days: 90, ordersADay: 200, notes: 200 },
      NOW,
    );
    expect(lists.size).toBe(91);
    expect(requests).toHaveLength(200);
    const bytes = [...lists.values()].map((list) => Buffer.byteLength(JSON.stringify(list)));
    expect(Math.max(...bytes)).toBeLessThan(8 * 1024 * 1024);
    const [first] = [...lists];
    expect(storedOrdersSchema.parse(first[1]).records).toHaveLength(200);
    // every day's list holds a note's order, so the close rewrites all 90 lists
    const linked = [...lists.values()]
      .slice(0, 90)
      .map(
        (list) =>
          storedOrdersSchema.parse(list).records.filter(({ record }) => record.request).length,
      );
    expect(Math.min(...linked)).toBeGreaterThan(0);
  });
});
