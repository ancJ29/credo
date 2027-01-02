import { joinByLink } from '@credo/bff/tests/join';
import { buildApp } from '@credo/bff';
import { newVersion } from '@credo/bff/ids';
import {
  createCStorageClient,
  PLAIN_KEY_HEADER,
  PLAIN_KEY_NAME,
  plainKeySchema,
  recordKeys,
  sha256Hex,
  storedAccountSchema,
  storedClientSchema,
  storedLinkSchema,
  storedRosterSchema,
} from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import { describe, expect, it } from 'vitest';
import { runRidge, type RidgeIo } from './ridge';

const KEYS = {
  C_STORAGE_URL: 'http://cs.test',
  INTERNAL_ACCESS_KEY: 'internal-key-xyz',
  SERVICE_CODE: 'bff',
  SERVICE_ACCESS_KEY: 'service-key-xyz',
};
const ORIGIN = 'https://app.example.test';
const WITH_ORIGIN = { ...KEYS, APP_ORIGIN: ORIGIN };

/** c-storage over `fetch`, in memory: one service, its records with a tag that changes at every
 * write, a write or removal over a tag that moved refused, and the register route. */
function memoryCStorage(options: { registered?: boolean } = {}) {
  const records = new Map<string, unknown>();
  const tags = new Map<string, string>();
  let registered = options.registered ?? false;
  let held = KEYS.SERVICE_ACCESS_KEY;
  const call: typeof fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const headers = new Headers(init?.headers);
    const reply = (status: number, body: unknown = {}) =>
      Promise.resolve(new Response(status === 204 ? null : JSON.stringify(body), { status }));
    if (url.pathname === '/api/services/rekey') {
      const { code, accessKey } = JSON.parse(init?.body as string) as {
        code: string;
        accessKey: string;
      };
      if (!registered || code !== KEYS.SERVICE_CODE) return reply(404);
      held = accessKey;
      return reply(200);
    }
    if (url.pathname === '/api/services/register') {
      if (registered) return reply(409);
      registered = true;
      return reply(201);
    }
    if (headers.get('x-access-key') !== held) return reply(403);
    const base = `/api/records/${KEYS.SERVICE_CODE}`;
    const precondition = (key: string) => {
      if (headers.get('if-none-match') === '*') return !records.has(key);
      const wanted = headers.get('if-match');
      return wanted === null || tags.get(key) === wanted;
    };
    if (init?.method === 'POST' && url.pathname === base) {
      const { key, data } = JSON.parse(init.body as string) as { key: string; data: unknown };
      if (!precondition(key)) return reply(412);
      records.set(key, data);
      const tag = newVersion();
      tags.set(key, tag);
      return reply(201, { tag });
    }
    if (url.pathname === base && url.searchParams.has('prefix')) {
      const prefix = url.searchParams.get('prefix') ?? '';
      const listed = [...records.keys()]
        .filter((key) => key.startsWith(prefix))
        .map((key) => ({ key, data: records.get(key), tag: tags.get(key) }));
      return reply(200, { records: listed, more: false });
    }
    const key = decodeURIComponent(url.pathname.slice(base.length + 1));
    if (init?.method === 'DELETE') {
      if (!precondition(key)) return reply(412);
      records.delete(key);
      tags.delete(key);
      return reply(204);
    }
    return records.has(key)
      ? reply(200, { record: { data: records.get(key), tag: tags.get(key) } })
      : reply(404);
  };
  return { records, call, held: () => held };
}

function run(
  argv: string[],
  env: Record<string, string | undefined>,
  call: typeof fetch,
  now?: () => number,
) {
  const lines = { out: [] as string[], shown: [] as string[], err: [] as string[] };
  const io: RidgeIo = {
    out: (line) => lines.out.push(line),
    show: (line) => lines.shown.push(line),
    err: (line) => lines.err.push(line),
    fetch: call,
    now,
  };
  return runRidge(argv, env, io).then((status) => ({ status, ...lines }));
}

function runWith(
  argv: string[],
  env: Record<string, string | undefined>,
  call: typeof fetch,
  input: string | undefined,
) {
  const lines = { out: [] as string[], shown: [] as string[], err: [] as string[] };
  const io: RidgeIo = {
    out: (line) => lines.out.push(line),
    show: (line) => lines.shown.push(line),
    err: (line) => lines.err.push(line),
    fetch: call,
    stdin: input === undefined ? undefined : () => Promise.resolve(input),
  };
  return runRidge(argv, env, io).then((status) => ({ status, ...lines }));
}

/** The address a fetch was given, whichever of its three shapes. */
const urlOf = (input: Parameters<typeof fetch>[0]): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

describe('the plain key command', () => {
  const never = (() => Promise.reject(new Error('no call is made'))) as typeof fetch;

  it('shows the key to the terminal alone, as the gate takes it, and names where it goes on the line it prints', async () => {
    const done = await run(['plain-key'], { INTERNAL_ACCESS_KEY: KEYS.INTERNAL_ACCESS_KEY }, never);
    expect(done.status).toBe(0);
    expect(done.shown).toHaveLength(1);
    const [key] = done.shown;
    expect(plainKeySchema.safeParse(key).success).toBe(true);
    expect(done.out).toEqual([
      `plain key: in the page's local storage as ${PLAIN_KEY_NAME}, in Bruno as plainKey`,
    ]);
    expect(done.err).toEqual([]);
    for (const line of [...done.out, ...done.err]) {
      expect(line).not.toContain(key);
      expect(line).not.toContain(KEYS.INTERNAL_ACCESS_KEY);
    }
    expect(key).not.toContain(KEYS.INTERNAL_ACCESS_KEY);
    // The gate of a BFF made with that key takes it, and a call without it is a 406.
    const app = buildApp({
      storage: {} as never,
      now: () => 0,
      origin: 'http://localhost',
      serviceKey: 'k',
      logger: false,
      bodyEncoding: 'on',
      plainKey: key,
    });
    app.get(
      '/api/probe',
      { config: { guard: { kind: 'open', why: 'a probe the test adds' } } },
      () => ({
        ok: true,
      }),
    );
    const call = (headers: Record<string, string>) =>
      app.inject({ method: 'GET', url: '/api/probe', headers });
    expect((await call({ [PLAIN_KEY_HEADER]: key })).statusCode).toBe(200);
    expect((await call({})).statusCode).toBe(406);
    await app.close();
  });

  it('is the same key at each run and needs no connection', async () => {
    const again = () => run(['plain-key'], { INTERNAL_ACCESS_KEY: 'another-secret' }, never);
    expect((await again()).shown).toEqual((await again()).shown);
  });

  it('is refused by name with nothing shown for no secret, an empty one or an argument too many', async () => {
    for (const [argv, env] of [
      [['plain-key'], {}],
      [['plain-key'], { INTERNAL_ACCESS_KEY: '' }],
      [['plain-key', 'extra'], { INTERNAL_ACCESS_KEY: KEYS.INTERNAL_ACCESS_KEY }],
    ] as const) {
      const done = await run([...argv], env, never);
      expect(done.status).not.toBe(0);
      expect(done.shown).toEqual([]);
      expect(done.out).toEqual([]);
    }
    expect((await run(['plain-key'], {}, never)).err).toEqual([
      'error: invalid environment: INTERNAL_ACCESS_KEY',
    ]);
    expect((await run(['plain-key', 'x'], KEYS, never)).status).toBe(2);
  });
});

describe('what the ops scripts ask of ridge', () => {
  it('registers the BFF’s service with the super-admin key, then says it is present', async () => {
    const { call } = memoryCStorage();
    const env = { ...KEYS, X_SUPER_ADMIN_KEY: 'admin' };

    expect(await run(['register'], env, call)).toMatchObject({
      status: 0,
      out: ['service registered'],
    });
    expect(await run(['register'], env, call)).toMatchObject({
      status: 0,
      out: ['service present'],
    });
  });

  it('replaces the service’s key with the one on the standard input, and prints no key', async () => {
    const { call, held } = memoryCStorage({ registered: true });
    const env = { ...KEYS, X_SUPER_ADMIN_KEY: 'admin' };

    const result = await runWith(['rekey'], env, call, 'brand-new-key-xyz\nignored\n');

    expect(result).toMatchObject({ status: 0, out: ['service rekeyed'], err: [] });
    expect(held()).toBe('brand-new-key-xyz');
    expect(JSON.stringify(result)).not.toContain('brand-new-key-xyz');
  });

  it('refuses a rekey with no key on the input, without the admin key, or for a service c-storage lacks', async () => {
    const env = { ...KEYS, X_SUPER_ADMIN_KEY: 'admin' };
    const registered = memoryCStorage({ registered: true });

    expect(await runWith(['rekey'], env, registered.call, '\n')).toMatchObject({ status: 2 });
    expect(await runWith(['rekey'], env, registered.call, undefined)).toMatchObject({ status: 2 });
    expect(await runWith(['rekey'], KEYS, registered.call, 'k\n')).toMatchObject({
      status: 1,
      err: ['error: invalid environment: X_SUPER_ADMIN_KEY'],
    });
    const none = memoryCStorage();
    expect(await runWith(['rekey'], env, none.call, 'k\n')).toMatchObject({
      status: 1,
      err: ['error: service bff is not registered in c-storage; nothing was changed'],
    });
    expect(none.held()).toBe(KEYS.SERVICE_ACCESS_KEY);
  });

  it('will not register without the super-admin key, and names the variable', async () => {
    const { call } = memoryCStorage();

    const result = await run(['register'], KEYS, call);

    expect(result).toMatchObject({
      status: 1,
      err: ['error: invalid environment: X_SUPER_ADMIN_KEY'],
    });
  });

  it('makes the operator and a join link, shows the link to the terminal alone, and stores its hash', async () => {
    const { records, call } = memoryCStorage({ registered: true });

    const result = await run(['operator', 'Boss'], WITH_ORIGIN, call);

    expect(result.status).toBe(0);
    const token = /join link https:\/\/app\.example\.test\/operator\/join#([\w-]{43})$/.exec(
      result.shown[0] ?? '',
    )?.[1];
    expect(result.shown).toEqual([
      `the operator is boss, join link ${ORIGIN}/operator/join#${token}`,
    ]);
    expect(result.out).toEqual(['operator boss made']);
    expect(result.out.join('\n')).not.toContain(token);
    const roster = storedRosterSchema.parse(records.get(recordKeys.operatorRoster));
    expect(roster.operators).toMatchObject([{ name: 'boss', state: 'invited', addedBy: null }]);
    const account = storedAccountSchema.parse(
      records.get(recordKeys.operatorAccount(roster.operators[0].id)),
    );
    expect(account.linkHash).toBe(await sha256Hex(token!));
    expect(JSON.stringify([...records.values()])).not.toContain(token);
  });

  it('names the operator "operator" when no name is given', async () => {
    const { records, call } = memoryCStorage();

    await run(['operator'], WITH_ORIGIN, call);

    expect(
      storedRosterSchema.parse(records.get(recordKeys.operatorRoster)).operators[0]?.name,
    ).toBe('operator');
  });

  it('refuses to make an operator that exists, and --replace gives a new-passkey link', async () => {
    const { records, call } = memoryCStorage();
    await run(['operator'], WITH_ORIGIN, call);
    const before = JSON.stringify([...records]);

    const refused = await run(['operator'], WITH_ORIGIN, call);
    expect(refused).toMatchObject({ status: 1, shown: [] });
    expect(refused.err[0]).toContain('--replace');
    expect(JSON.stringify([...records])).toBe(before);

    const replaced = await run(['operator', '--replace'], WITH_ORIGIN, call);
    expect(replaced).toMatchObject({ status: 0, out: ['operator operator replaced'] });
    expect(replaced.shown[0]).toMatch(/^the operator is operator, new-passkey link https:\/\/app/);
    expect(JSON.stringify([...records])).not.toBe(before);
    const token = replaced.shown[0].split('#')[1];
    expect(JSON.stringify([...records])).not.toContain(token);
    // The link replaces the passkeys held and ends their sessions, so it is no first-passkey link.
    expect(
      storedLinkSchema.parse(records.get(recordKeys.operatorLink(await sha256Hex(token)))),
    ).toMatchObject({ kind: 'replace', madeBy: null });
  });

  it('takes a named operator after --replace, and refuses one that is not there or is no name', async () => {
    const { call } = memoryCStorage();

    const none = await run(['operator', '--replace', 'second'], WITH_ORIGIN, call);
    expect(none).toMatchObject({ status: 1, shown: [] });
    expect(none.err[0]).toContain('there is no operator second');
    expect(await run(['operator', 'no spaces'], WITH_ORIGIN, call)).toMatchObject({
      status: 1,
      err: ['error: that is not an operator name'],
    });
    await run(['operator', 'second'], WITH_ORIGIN, call);
    expect((await run(['operator', '--replace', 'second'], WITH_ORIGIN, call)).status).toBe(0);
  });

  it('--replace finds the operator the way a create refuses one, trimmed and without case', async () => {
    const { records, call } = memoryCStorage();
    await run(['operator', 'kho'], WITH_ORIGIN, call);
    const roster = storedRosterSchema.parse(records.get(recordKeys.operatorRoster));
    records.set(recordKeys.operatorRoster, {
      operators: roster.operators.map((line) => ({ ...line, name: ' Kho ' })),
    });

    const result = await run(['operator', '--replace', 'kho'], WITH_ORIGIN, call);

    expect(result).toMatchObject({ status: 0, out: ['operator kho replaced'] });
    expect(result.shown[0]).toMatch(/new-passkey link/);
  });

  it('names no address it was not given, or one a passkey cannot be bound to', async () => {
    const { records, call } = memoryCStorage();

    for (const env of [KEYS, { ...KEYS, APP_ORIGIN: 'http://127.0.0.1:3181' }]) {
      expect(await run(['operator'], env, call)).toMatchObject({
        status: 1,
        err: ['error: invalid environment: APP_ORIGIN'],
        shown: [],
      });
    }
    expect(records.size).toBe(0);
  });

  it('will not give a link to an operator whose account is gone', async () => {
    const { records, call } = memoryCStorage();
    await run(['operator'], WITH_ORIGIN, call);
    const roster = storedRosterSchema.parse(records.get(recordKeys.operatorRoster));
    records.delete(recordKeys.operatorAccount(roster.operators[0].id));

    const result = await run(['operator', '--replace'], WITH_ORIGIN, call);

    expect(result).toMatchObject({ status: 1, shown: [] });
    expect(result.err[0]).toContain('has no account');
  });

  it('makes a link the BFF accepts: the operator joins by it with a passkey', async () => {
    const { call } = memoryCStorage();
    const result = await run(['operator'], WITH_ORIGIN, call);
    const token = result.shown[0].split('#')[1];
    const storage = createCStorageClient({
      baseUrl: KEYS.C_STORAGE_URL,
      internalAccessKey: KEYS.INTERNAL_ACCESS_KEY,
      serviceCode: KEYS.SERVICE_CODE,
      accessKey: KEYS.SERVICE_ACCESS_KEY,
      fetch: call,
    });
    const app = buildApp({
      storage,
      now: () => Date.now(),
      origin: ORIGIN,
      serviceKey: KEYS.SERVICE_ACCESS_KEY,
      logger: false,
    });

    const { session } = await joinByLink(app, token, ORIGIN);

    expect(session.operator.name).toBe('operator');
  });

  it('makes a client by the operator’s create and prints the root’s first password to out', async () => {
    const { records, call } = memoryCStorage();

    const result = await run(['tenant', 'check-acme', 'Check Co'], KEYS, call);

    expect(result.status).toBe(0);
    expect(result.out).toHaveLength(1);
    expect(result.shown).toEqual([]);
    expect(storedClientSchema.parse(records.get(recordKeys.client('check-acme'))).name).toBe(
      'Check Co',
    );
    expect(JSON.stringify([...records.values()])).not.toContain(result.out[0]);
  });

  it('stamps the client it makes with the time it was made, so ridge’s list is newest first', async () => {
    const { records, call } = memoryCStorage();
    const before = Date.now();

    await run(['tenant', 'check-acme', 'Check Co'], KEYS, call);

    const { madeAt } = storedClientSchema.parse(records.get(recordKeys.client('check-acme')));
    expect(madeAt).toBeGreaterThanOrEqual(before);
    expect(madeAt).toBeLessThanOrEqual(Date.now());
  });

  it('refuses a taken code, a bad code and a missing name', async () => {
    const { call } = memoryCStorage();
    await run(['tenant', 'check-acme', 'Check Co'], KEYS, call);

    expect(await run(['tenant', 'check-acme', 'Other'], KEYS, call)).toMatchObject({
      status: 1,
      err: ['error: the code check-acme names a client already'],
    });
    expect((await run(['tenant', 'Bad Code', 'x'], KEYS, call)).status).toBe(1);
    expect((await run(['tenant', 'good-code'], KEYS, call)).status).toBe(1);
  });

  it('refuses a code kept back for the app’s own address, and writes nothing', async () => {
    const { records, call } = memoryCStorage();
    for (const code of ['operator', 'www', 'app']) {
      expect(await run(['tenant', code, 'Kept'], KEYS, call), code).toMatchObject({
        status: 1,
        err: [`error: the code ${code} names a client already`],
      });
    }
    expect(records.size).toBe(0);
  });

  const CHECK = 'check-20261107t085500z';

  it('untenant deletes the client the tenant command made, every record of it, and frees the code', async () => {
    const { records, call } = memoryCStorage();
    await run(['tenant', CHECK, 'Check Co'], KEYS, call);
    expect(records.size).toBe(3);

    const result = await run(['untenant', CHECK], KEYS, call);

    expect(result.err).toEqual([]);
    expect(result).toMatchObject({ status: 0, out: [`client ${CHECK} deleted`] });
    expect(records.size).toBe(0);
    expect((await run(['tenant', CHECK, 'Again'], KEYS, call)).status).toBe(0);
  });

  it('tenant-id prints the id the code names, refuses a code with no client and a bad code', async () => {
    const { records, call } = memoryCStorage();
    await run(['tenant', 'check-acme', 'Check Co'], KEYS, call);

    const result = await run(['tenant-id', 'check-acme'], KEYS, call);

    expect(result).toMatchObject({
      status: 0,
      out: [storedClientSchema.parse(records.get(recordKeys.client('check-acme'))).id],
    });
    expect(await run(['tenant-id', 'check-none'], KEYS, call)).toMatchObject({
      status: 1,
      err: ['error: no client check-none here'],
    });
    expect((await run(['tenant-id', 'Bad Code'], KEYS, call)).status).toBe(1);
  });

  it('untenant on a check code with no client is a quiet success', async () => {
    const { call } = memoryCStorage();

    expect(await run(['untenant', CHECK], KEYS, call)).toMatchObject({
      status: 0,
      out: [`no client ${CHECK} to delete`],
    });
  });

  it('untenant refuses any code that is not the check’s own, and deletes nothing', async () => {
    const { records, call } = memoryCStorage();
    await run(['tenant', 'acme', 'A real client'], KEYS, call);

    for (const code of ['acme', 'check-acme', 'Bad Code', 'check-20261107t085500z-x']) {
      expect(await run(['untenant', code], KEYS, call)).toMatchObject({
        status: 1,
        err: ['error: untenant deletes only the deploy check’s own client, check-<date>t<time>z'],
      });
    }
    expect((await run(['untenant'], KEYS, call)).status).toBe(1);
    expect(records.size).toBe(3);
  });

  it('untenant says nothing was deleted when the client moved under it, and exits 1', async () => {
    const { records, call } = memoryCStorage();
    await run(['tenant', CHECK, 'Check Co'], KEYS, call);
    const refuseIndexRemoval: typeof fetch = (input, init) =>
      init?.method === 'DELETE' && urlOf(input).endsWith(encodeURIComponent(`client.${CHECK}`))
        ? Promise.resolve(new Response('{}', { status: 412 }))
        : call(input, init);

    expect(await run(['untenant', CHECK], KEYS, refuseIndexRemoval)).toMatchObject({
      status: 1,
      err: [`error: nothing was deleted: the client ${CHECK} changed while it was being read`],
    });
    expect(records.has(`client.${CHECK}`)).toBe(true);
  });

  it('untenant says nothing was deleted when another deletion under the code is unfinished', async () => {
    const { call } = memoryCStorage();
    await run(['tenant', CHECK, 'Check Co'], KEYS, call);
    await call(`${KEYS.C_STORAGE_URL}/api/records/${KEYS.SERVICE_CODE}`, {
      method: 'POST',
      headers: { 'x-access-key': KEYS.SERVICE_ACCESS_KEY },
      body: JSON.stringify({
        key: recordKeys.clientDeletion(CHECK),
        data: {
          id: demoId(1),
          name: 'x',
          by: demoId(0),
          startedAt: 1,
        },
      }),
    });

    expect(await run(['untenant', CHECK], KEYS, call)).toMatchObject({
      status: 1,
      err: [
        `error: nothing was deleted: an earlier deletion under the code ${CHECK} is still unfinished`,
      ],
    });
  });

  it('untenant refuses a client whose line names another box, deleting nothing', async () => {
    const { records, call } = memoryCStorage();
    await run(['tenant', CHECK, 'Check Co'], KEYS, call);
    const line = records.get(`client.${CHECK}`) as object;
    records.set(`client.${CHECK}`, { ...line, box: 'b2' });
    const before = new Map(records);

    expect(await run(['untenant', CHECK], KEYS, call)).toMatchObject({
      status: 1,
      err: [expect.stringMatching(new RegExp(`${CHECK}.*box b2.*nothing was deleted`))],
    });
    expect(records).toEqual(before);
  });

  it('untenant says how many records are left when the sweep could not remove them', async () => {
    const { call } = memoryCStorage();
    await run(['tenant', CHECK, 'Check Co'], KEYS, call);
    const refuseTenantRemoval: typeof fetch = (input, init) =>
      init?.method === 'DELETE' && decodeURIComponent(urlOf(input)).includes('/tenant.')
        ? Promise.resolve(new Response('{}', { status: 412 }))
        : call(input, init);

    expect(await run(['untenant', CHECK], KEYS, refuseTenantRemoval)).toMatchObject({
      status: 1,
      err: [`error: the client ${CHECK} is out of the list but 2 records are left`],
    });
  });

  describe('clear-checks', () => {
    // The sweep's clock: 2026-11-07 12:00:00 UTC, so two hours back is 10:00:00.
    const NOW = Date.UTC(2026, 10, 7, 12, 0, 0);
    const OLD = 'check-20261107t095959z';
    const OLD_TOO = 'check-20261106t235900z';
    const YOUNG = 'check-20261107t100001z';
    const EDGE = 'check-20261107t100000z';
    const tenant = (call: typeof fetch, code: string) => run(['tenant', code, 'Co'], KEYS, call);
    const sweep = (call: typeof fetch) => run(['clear-checks'], KEYS, call, () => NOW);

    it('deletes a check client older than two hours whole, and a line names it', async () => {
      const { records, call } = memoryCStorage();
      await tenant(call, OLD);
      await tenant(call, OLD_TOO);

      const result = await sweep(call);

      expect(result).toMatchObject({ status: 0, err: [] });
      expect([...result.out].sort()).toEqual(
        [
          `client ${OLD} deleted`,
          `client ${OLD_TOO} deleted`,
          'clear-checks: 2 deleted, 0 failed',
        ].sort(),
      );
      expect(result.out.at(-1)).toBe('clear-checks: 2 deleted, 0 failed');
      expect(records.size).toBe(0);
    });

    it('leaves a check client younger than two hours, or exactly two, with all its records', async () => {
      const { records, call } = memoryCStorage();
      await tenant(call, YOUNG);
      await tenant(call, EDGE);

      const result = await sweep(call);

      expect(result).toMatchObject({ status: 0, out: ['clear-checks: 0 deleted, 0 failed'] });
      expect(records.size).toBe(6);
    });

    it('never selects a real client’s code, however old', async () => {
      const { records, call } = memoryCStorage();
      for (const code of [
        'acme',
        'check-acme',
        'old-check-20200101t000000z',
        'check-20200101t000000z-x',
      ])
        await tenant(call, code);
      await tenant(call, OLD);

      const result = await sweep(call);

      expect(result.out).toEqual([`client ${OLD} deleted`, 'clear-checks: 1 deleted, 0 failed']);
      expect(records.size).toBe(12);
    });

    it('leaves a code whose stamp is not a real moment', async () => {
      const { records, call } = memoryCStorage();
      for (const code of [
        'check-20261307t000000z',
        'check-20260230t000000z',
        'check-20200101t250000z',
      ])
        await tenant(call, code);

      const result = await sweep(call);

      expect(result.out).toEqual(['clear-checks: 0 deleted, 0 failed']);
      expect(records.size).toBe(9);
    });

    it('reports a delete that fails, still runs the rest, and exits 1', async () => {
      const { records, call } = memoryCStorage();
      await tenant(call, OLD);
      await tenant(call, OLD_TOO);
      // OLD_TOO sorts first (older stamps are made first, ties go by code), so the failure comes
      // before the delete that must still run.
      const refuseFirstIndex: typeof fetch = (input, init) =>
        init?.method === 'DELETE' && urlOf(input).endsWith(encodeURIComponent(`client.${OLD_TOO}`))
          ? Promise.resolve(new Response('{}', { status: 412 }))
          : call(input, init);

      const result = await sweep(refuseFirstIndex);

      expect(result).toMatchObject({
        status: 1,
        err: [`error: nothing was deleted: the client ${OLD_TOO} changed while it was being read`],
        out: [`client ${OLD} deleted`, 'clear-checks: 1 deleted, 1 failed'],
      });
      expect(records.has(`client.${OLD_TOO}`)).toBe(true);
      expect(records.has(`client.${OLD}`)).toBe(false);
    });

    it('on a service with no clients, says nothing was due', async () => {
      const { call } = memoryCStorage();

      expect(await sweep(call)).toMatchObject({
        status: 0,
        out: ['clear-checks: 0 deleted, 0 failed'],
      });
    });

    it('reads the real clock when none is given', async () => {
      const { records, call } = memoryCStorage();
      await tenant(call, OLD);

      expect(await run(['clear-checks'], KEYS, call)).toMatchObject({ status: 0 });
      expect(records.size).toBe(0);
    });
  });

  it('names the variables at fault, never a value, and a command it does not know', async () => {
    const { call } = memoryCStorage();

    const missing = await run(['operator'], { ...WITH_ORIGIN, INTERNAL_ACCESS_KEY: '' }, call);
    expect(missing.err).toEqual(['error: invalid environment: INTERNAL_ACCESS_KEY']);
    expect(await run(['nothing'], KEYS, call)).toMatchObject({ status: 1 });
    expect(await run([], KEYS, call)).toMatchObject({ status: 1 });
  });

  it('reports a store that refuses, without the key', async () => {
    const { call } = memoryCStorage();

    const result = await run(['operator'], { ...WITH_ORIGIN, SERVICE_ACCESS_KEY: 'wrong' }, call);

    expect(result.status).toBe(1);
    expect(result.err.join()).not.toContain('wrong');
  });

  it('reports a store that does not answer', async () => {
    const result = await run(['operator'], WITH_ORIGIN, () => Promise.reject(new Error('down')));

    expect(result).toMatchObject({
      status: 1,
      err: ['error: c-storage did not answer GET a operator record'],
    });
  });
});

describe('the photo sweep', () => {
  it('is reached by ridge with the store the environment names, and is refused without it', async () => {
    const server = memoryCStorage();
    const page = '<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>';
    const call: typeof fetch = (input, init) =>
      urlOf(input).startsWith('http://photos.test')
        ? Promise.resolve(new Response(page))
        : server.call(input, init);
    const store = {
      PHOTO_STORE_URL: 'http://photos.test/bucket',
      PHOTO_STORE_KEY_ID: 'id',
      PHOTO_STORE_KEY_SECRET: 'secret',
    };
    const listed = await run(['photo-sweep', 'list', 'fjord'], { ...KEYS, ...store }, call);
    expect(listed.status).toBe(0);
    expect(listed.out).toEqual([expect.stringMatching(/^to delete: 0 photos \(list 0-/)]);
    const bare = await run(['photo-sweep', 'list', 'fjord'], KEYS, call);
    expect(bare.status).toBe(2);
    expect(bare.err.join()).toContain('photo-sweep list <env>');
  });
});
