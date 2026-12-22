import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@credo/bff/clients';
import { newVersion } from '@credo/bff/ids';
import { buildCStorage } from '@credo/bff/tests/build';
import { freshTenant, type RunningCStorage, startCStorage } from '@credo/bff/tests/c-storage';
import { recordKeys, type CStorageClient } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runRidge } from './ridge';

let from: RunningCStorage;
let to: RunningCStorage;
let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'credo-ridge-copy-test-'));
  const binary = join(dir, 'c-storage');
  await buildCStorage(binary);
  from = await startCStorage(binary);
  to = await startCStorage(binary);
});
afterAll(async () => {
  await from.stop();
  await to.stop();
  await rm(dir, { recursive: true, force: true });
});

type Tenant = Awaited<ReturnType<typeof freshTenant>>;
type Fetch = typeof fetch;

const addressOf = (input: Parameters<Fetch>[0]) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

/** The connection as ops/company-restore.sh gives it: the target's four variables as they are, the
 * source's four under `FROM_`. */
const envOf = (source: Tenant, target: Tenant) => ({
  C_STORAGE_URL: target.connection.baseUrl,
  INTERNAL_ACCESS_KEY: target.connection.internalAccessKey,
  SERVICE_CODE: target.serviceCode,
  SERVICE_ACCESS_KEY: target.accessKey,
  FROM_C_STORAGE_URL: source.connection.baseUrl,
  FROM_INTERNAL_ACCESS_KEY: source.connection.internalAccessKey,
  FROM_SERVICE_CODE: source.serviceCode,
  FROM_SERVICE_ACCESS_KEY: source.accessKey,
});

/** Two stores, each with a service of its own, and the command run over them. `writes` lists every
 * POST and DELETE that reached the target, `fetch` standing between the command and both stores. */
async function pair() {
  const source = await freshTenant(from);
  const target = await freshTenant(to);
  const writes: string[] = [];
  const base: Fetch = (input, init) => {
    const method = init?.method ?? 'GET';
    if ((method === 'POST' || method === 'DELETE') && addressOf(input).startsWith(to.baseUrl))
      writes.push(`${method} ${addressOf(input)}`);
    return fetch(input, init);
  };
  async function run(
    argv: string[],
    options: { env?: Record<string, string>; fetch?: Fetch } = {},
  ) {
    const lines = { out: [] as string[], err: [] as string[] };
    const status = await runRidge(argv, options.env ?? envOf(source, target), {
      out: (line) => lines.out.push(line),
      show: () => {
        throw new Error('copy-company shows nothing on the terminal');
      },
      err: (line) => lines.err.push(line),
      fetch: options.fetch ?? base,
    });
    return { status, ...lines };
  }
  return { source, target, writes, run, base };
}

/** A company on the source made as the operator's create makes it, with `sessions` sessions. */
async function company(store: CStorageClient, code: string, sessions: number) {
  const made = await createClient(store, { code, name: code, madeAt: Date.now() });
  if (made === 'taken') throw new Error('taken');
  const keys = recordKeys.tenant(made.id);
  const writes = Array.from({ length: sessions }, (_, i) => {
    const n = String(i).padStart(4, '0');
    return () => store.putRecord(keys.session(`c${n}`), { id: `c${n}`, name: `Khách ${n}` });
  });
  for (let at = 0; at < writes.length; at += 50)
    await Promise.all(writes.slice(at, at + 50).map((write) => write()));
  return { id: made.id, keys };
}

/** Every record of a company with its tag, in key order: the same until one of them is written. With
 * `'data'`, with what it holds instead, which is how two boxes are compared: each makes its own tags. */
async function held(store: CStorageClient, id: string, by: 'tag' | 'data' = 'tag') {
  const all: string[] = [];
  let after: string | undefined;
  for (;;) {
    const page = await store.listRecords(recordKeys.tenant(id).all, after);
    all.push(...page.records.map((r) => `${r.key}@${JSON.stringify(r[by])}`));
    if (!page.more) return all;
    after = page.records[page.records.length - 1].key;
  }
}

describe('ridge copy-company', () => {
  it('copies one company, prints it before and after, and leaves a neighbour on the target as it was', async () => {
    const { source, target, writes, run } = await pair();
    const one = await company(source.client, 'copy-one', 420);
    // A company on the target whose id begins with the copied one's.
    const near = `${one.id}x`;
    await target.client.putRecord(recordKeys.tenant(near).session('c0'), { id: 'c0' });
    const nearBefore = await held(target.client, near);

    const done = await run(['copy-company', 'copy-one']);
    expect(done.err).toEqual([]);
    expect(done.status).toBe(0);
    expect(done.out).toEqual([
      'copy-one before: the source holds 422 records, 422 differ on the target',
      'copy-one: 200 written, 0 removed',
      'copy-one: 200 written, 0 removed',
      'copy-one: 22 written, 0 removed',
      'copy-one after: the source holds 422 records, 0 differ on the target',
    ]);
    expect(await held(target.client, one.id, 'data')).toEqual(
      await held(source.client, one.id, 'data'),
    );
    expect(await held(target.client, near)).toEqual(nearBefore);

    // Run again, the target holds all of it and nothing is written.
    writes.length = 0;
    const again = await run(['copy-company', 'copy-one']);
    expect(again.status).toBe(0);
    expect(again.out).toEqual([
      'copy-one before: the source holds 422 records, 0 differ on the target',
      'copy-one: 0 written, 0 removed',
      'copy-one after: the source holds 422 records, 0 differ on the target',
    ]);
    expect(writes).toEqual([]);
  }, 120_000);

  it('takes the code as the product does, and refuses a target that names the code under another id', async () => {
    const { source, target, run } = await pair();
    const one = await company(source.client, 'copy-case', 3);
    // The target's index names the same company: the copy goes on, however the code was typed.
    const index = await source.client.getRecord(recordKeys.client('copy-case'));
    await target.client.putRecord(recordKeys.client('copy-case'), index!.data);
    const typed = await run(['copy-company', ' Copy-Case ']);
    expect(typed.err).toEqual([]);
    expect(typed.status).toBe(0);
    expect(typed.out.at(-1)).toBe(
      'copy-case after: the source holds 5 records, 0 differ on the target',
    );
    expect(await held(target.client, one.id, 'data')).toEqual(
      await held(source.client, one.id, 'data'),
    );

    // A target remade since: the code names another company there, and nothing is written.
    const remade = await pair();
    const two = await company(remade.source.client, 'copy-remade', 3);
    await company(remade.target.client, 'copy-remade', 2);
    const refused = await remade.run(['copy-company', 'copy-remade']);
    expect(refused).toEqual({
      status: 2,
      out: [],
      err: ['error: the target names copy-remade under another company id: nothing was written'],
    });
    expect(remade.writes).toEqual([]);
    expect(await held(remade.target.client, two.id)).toEqual([]);
  });

  it('refuses a source line naming another box by name, writing nothing and reading no records', async () => {
    const { source, writes, run } = await pair();
    const one = await company(source.client, 'copy-b2', 3);
    const line = await source.client.getRecord(recordKeys.client('copy-b2'));
    await source.client.putRecord(
      recordKeys.client('copy-b2'),
      { ...(line!.data as object), box: 'b2' },
      line!.tag,
    );
    const refused = await run(['copy-company', 'copy-b2']);
    expect(refused).toEqual({
      status: 2,
      out: [],
      err: ["error: the source's line for copy-b2 names box b2: nothing was written"],
    });
    expect(writes).toEqual([]);
    expect((await held(source.client, one.id)).length).toBeGreaterThan(0);
  });

  it('refuses a code the source has no company for, before anything is written', async () => {
    const { writes, run } = await pair();
    const refused = await run(['copy-company', 'no-such']);
    expect(refused).toEqual({
      status: 2,
      out: [],
      err: ['error: the source holds no company with the code no-such'],
    });
    expect(writes).toEqual([]);
  });

  it('refuses a missing code, a bad one and a second argument, and the same service twice', async () => {
    const { source, target, writes, run } = await pair();
    for (const argv of [
      ['copy-company'],
      ['copy-company', 'Bad Code'],
      ['copy-company', 'a-b', 'c-d'],
    ]) {
      const refused = await run(argv);
      expect(refused.status).toBe(2);
      expect(refused.err[0]).toMatch(/^error: usage: register /);
    }
    const same = await run(['copy-company', 'a-b'], { env: envOf(target, target) });
    expect(same).toEqual({
      status: 2,
      out: [],
      err: ['error: the source and the target are the same service'],
    });
    const mixed = envOf(source, target);
    delete (mixed as Record<string, string>)['FROM_C_STORAGE_URL'];
    const lacking = await run(['copy-company', 'a-b'], { env: mixed });
    expect(lacking.status).toBe(1);
    expect(writes).toEqual([]);
  });

  it('ends red when the target still differs after the copy', async () => {
    const { source, base, run } = await pair();
    await company(source.client, 'copy-two', 3);
    // The target answers saved to one write and keeps nothing.
    let dropped = false;
    const dropping: Fetch = (input, init) => {
      if (init?.method === 'POST' && addressOf(input).startsWith(to.baseUrl) && !dropped) {
        dropped = true;
        return Promise.resolve(
          new Response(JSON.stringify({ tag: newVersion() }), { status: 201 }),
        );
      }
      return base(input, init);
    };
    const red = await run(['copy-company', 'copy-two'], { fetch: dropping });
    expect(red.status).toBe(1);
    expect(red.err).toEqual(['error: copy-two: the target differs after the copy']);
    expect(red.out.at(-1)).toBe(
      'copy-two after: the source holds 5 records, 1 differ on the target',
    );
  });

  it('checks any company code without a connection, and refuses what is no code', async () => {
    const { run } = await pair();
    const lines = { out: [] as string[], err: [] as string[] };
    const status = await runRidge(
      ['copy-company', '--check', ' Some-Real-Client '],
      {},
      {
        out: (line) => lines.out.push(line),
        show: () => undefined,
        err: (line) => lines.err.push(line),
      },
    );
    expect({ status, ...lines }).toEqual({
      status: 0,
      out: ['checked: some-real-client is a company code'],
      err: [],
    });
    for (const argv of [
      ['copy-company', '--check'],
      ['copy-company', '--check', 'Bad Code'],
      ['copy-company', '--check', 'a-b', 'c-d'],
    ]) {
      expect((await run(argv)).status).toBe(2);
    }
  });

  it('reads a company’s count and fingerprint and its first neighbour’s, writing nothing', async () => {
    const { target, writes, run } = await pair();
    const env = { ...envOf(target, target) };
    const one = await company(target.client, 'real-one', 3);
    await company(target.client, 'real-zed', 2);
    const ant = await company(target.client, 'real-ant', 1);
    const antBefore = await held(target.client, ant.id);
    const alone = await run(['company-hash', ' Real-One '], { env });
    expect(alone.status).toBe(0);
    expect(alone.out).toEqual([
      expect.stringMatching(/^company real-one: \d+ records, [0-9a-f]{16}$/),
    ]);
    const both = await run(['company-hash', '--neighbour', 'real-one'], { env });
    expect(both.out).toEqual([
      alone.out[0],
      expect.stringMatching(/^neighbour real-ant: \d+ records, [0-9a-f]{16}$/),
    ]);
    // another record of the named company changes its fingerprint and leaves the neighbour's
    await target.client.putRecord(one.keys.session('c0001'), { id: 'c0001', name: 'Đổi' });
    const after = await run(['company-hash', '--neighbour', 'real-one'], { env });
    expect(after.out[0]).not.toBe(alone.out[0]);
    expect(after.out[1]).toBe(both.out[1]);
    expect(await held(target.client, ant.id)).toEqual(antBefore);
    expect(writes).toEqual([]);
    const lone = await pair();
    await company(lone.target.client, 'real-solo', 1);
    expect(
      (
        await lone.run(['company-hash', '--neighbour', 'real-solo'], {
          env: envOf(lone.target, lone.target),
        })
      ).out.at(-1),
    ).toBe('neighbour: none');
  });

  it('refuses a company that is not on the service, is moving or lives on another box, and a bad call', async () => {
    const { target, run } = await pair();
    const env = { ...envOf(target, target) };
    await company(target.client, 'real-b2', 1);
    const line = await target.client.getRecord(recordKeys.client('real-b2'));
    await target.client.putRecord(
      recordKeys.client('real-b2'),
      { ...(line!.data as object), box: 'b2' },
      line!.tag,
    );
    expect(await run(['company-hash', 'nobody'], { env })).toMatchObject({
      status: 2,
      err: ['error: nobody is not on this service'],
    });
    expect(await run(['company-hash', 'real-b2'], { env })).toMatchObject({
      status: 2,
      err: ["error: real-b2's line names box b2: nothing was read"],
    });
    for (const argv of [
      ['company-hash'],
      ['company-hash', '--neighbour'],
      ['company-hash', 'Bad Code'],
      ['company-hash', 'a-b', 'c-d'],
    ]) {
      expect((await run(argv, { env })).status).toBe(2);
    }
  });
});
