import {
  AUTH_HEADER,
  BUDGET_MARGIN_MS,
  CLIENT_HEADER,
  copyRoute,
  DEVICE_HEADER,
  readEntriesByTarget,
  ROUTES,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientOf, type RunningAudit, startAudit } from '../tests/audit';
import { freshTenant, type RunningCStorage, startCStorage } from '../tests/c-storage';
import { CODE, DEVICE, ORIGIN, ROOT, seedTenant } from '../tests/tenant';
import { readEnv } from './env';
import { createLambdaHandler } from './lambda';
import { buildBff } from './server';

let cs: RunningCStorage;
let audit: RunningAudit;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
  audit = await startAudit(inject('auditBinary'));
});
afterAll(async () => {
  await cs.stop();
  await audit.stop();
});

const DOOR = 'door-key-one';
const door = { 'x-front-door-key': DOOR, [CLIENT_HEADER]: CODE };

const urlOf = (input: Parameters<typeof fetch>[0]) =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

/** The store as the back end sends to it: every call to it is written down ("PUT /path"), and while
 * `hang` is set a call to it ends only by its signal, which counts the cut. */
function storeThat() {
  const seen = { sent: [] as string[], cut: 0, hang: false, after: (_call: string) => {} };
  const send: typeof fetch = async (input, init) => {
    const call = `${init?.method ?? 'GET'} ${urlOf(input)}`;
    const toStore = urlOf(input).startsWith(cs.baseUrl);
    if (toStore) seen.sent.push(call);
    if (toStore && seen.hang) {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          seen.cut += 1;
          reject(new Error('aborted'));
        });
      });
    }
    const answer = await fetch(input, init);
    if (toStore) seen.after(call);
    return answer;
  };
  return { seen, send };
}

/** A back end on a company with its root signed in, on a store the test can make hang. */
async function setUp(deadline: { budgetMs: number; clock?: () => number }) {
  const tenant = await freshTenant(cs);
  await seedTenant(tenant.client, CODE);
  const store = storeThat();
  const lines: Record<string, unknown>[] = [];
  const env = {
    PORT: '3199',
    C_STORAGE_URL: cs.baseUrl,
    INTERNAL_ACCESS_KEY: cs.internalAccessKey,
    SERVICE_CODE: tenant.serviceCode,
    SERVICE_ACCESS_KEY: tenant.accessKey,
    APP_ORIGIN: ORIGIN,
    FRONT_DOOR_KEYS: DOOR,
    BODY_ENCODING: 'off',
    ENV_NAME: 'local',
    AUDIT_URL: audit.keyedUrl,
    AUDIT_KEY: audit.key,
  };
  const options = {
    logger: { stream: { write: (line: string) => void lines.push(JSON.parse(line) as never) } },
    deadline: { ...deadline, fetch: store.send },
  };
  const app = buildBff(readEnv(env), options);
  // A sign-in spends longer than a short budget: it is made on a back end of the same store with
  // the usual one.
  const signing = buildBff(readEnv(env), { logger: false });
  const signedIn = await signing.inject({
    method: 'POST',
    url: ROUTES.signIn,
    headers: { ...door, [DEVICE_HEADER]: DEVICE },
    payload: ROOT,
  });
  const authId = signedIn.json<{ authId: string }>().authId;
  const call = (url: string, payload?: object) =>
    app.inject({
      method: payload === undefined ? 'GET' : 'POST',
      url,
      headers: { ...door, [AUTH_HEADER]: authId, [DEVICE_HEADER]: DEVICE },
      ...(payload === undefined ? {} : { payload }),
    });
  await signing.close();
  return { app, call, store, lines, tenant, env };
}

describe('a signed-in call on a store that does not answer', () => {
  it('answers the back end’s 503, cuts every wait, and writes a line whose cause is the budget and holds no key', async () => {
    // The clock stands still, so no stall of the machine spends the budget before the first send;
    // the hung store's call ends by the budget's own timer, which starts as that call is sent.
    const t = await setUp({ budgetMs: 30, clock: () => 1_000_000 });
    t.store.seen.sent.length = 0;
    t.store.seen.hang = true;

    const reply = await t.call(copyRoute('customers'));

    expect(reply.statusCode).toBe(503);
    expect(reply.json()).toEqual({ error: 'Service unavailable' });
    expect(t.store.seen.sent.length).toBeGreaterThan(0);
    expect(t.store.seen.cut).toBe(t.store.seen.sent.length);
    const failed = t.lines.filter((line) => line.msg === 'request failed');
    expect(failed).toHaveLength(1);
    const written = JSON.stringify(failed[0]);
    expect(written).toMatch(/budget/);
    for (const secret of [cs.internalAccessKey, t.tenant.accessKey, 'client.acme-co', 'session.']) {
      expect(written).not.toContain(secret);
    }
    await t.app.close();
  });

  it('answers an import whose budget is spent as its one write is answered, and still sends the entry of each row saved', async () => {
    let time = 1_000_000;
    const t = await setUp({ budgetMs: 60_000, clock: () => time });
    t.store.seen.sent.length = 0;
    // The budget is spent as the rows' one write is answered (a write is a POST to the store).
    t.store.seen.after = (call) => {
      if (call.startsWith('POST')) time += 60_000;
    };

    const reply = await t.call(ROUTES.customers + '/import', {
      rows: [1, 2, 3].map((n) => ({ code: `KH-${n}`, name: `Khách ${n}`, extra: {} })),
    });

    expect(reply.statusCode).toBe(200);
    const results = reply.json<{
      results: { kind: string; reason?: string; record?: { id: string } }[];
    }>().results;
    expect(results.map((one) => one.reason ?? one.kind)).toEqual(['added', 'added', 'added']);
    expect(t.store.seen.sent.filter((call) => call.startsWith('POST'))).toHaveLength(1);

    const clientId = (await t.tenant.client.getRecord(`client.${CODE}`))?.data as { id: string };
    const token = await clientOf(audit).mintToken(clientId.id);
    for (const { record } of results) {
      const read = { readUrl: audit.openUrl, token };
      expect(await readEntriesByTarget(read, record!.id)).toHaveLength(1);
    }
    await t.app.close();
  });
});

/** An HTTP API event, payload 2.0, for one GET. */
const event = (path: string) => ({
  version: '2.0',
  routeKey: '$default',
  rawPath: path,
  rawQueryString: '',
  headers: door,
  requestContext: {
    accountId: 'anonymous',
    apiId: 'api-id',
    domainName: 'api.example.invalid',
    http: { method: 'GET', path, protocol: 'HTTP/1.1', sourceIp: '127.0.0.1', userAgent: 'test' },
    requestId: 'request-id',
    routeKey: '$default',
    stage: '$default',
    time: '28/Oct/2026:09:00:00 +0000',
    timeEpoch: 0,
  },
  isBase64Encoded: false,
});

describe('a call on the function', () => {
  it('has the time the host says is left, less the margin, for its waits on the store', async () => {
    const tenant = await freshTenant(cs);
    await seedTenant(tenant.client, CODE);
    const store = storeThat();
    store.seen.hang = true;
    const lines: Record<string, unknown>[] = [];
    const env = {
      C_STORAGE_URL: cs.baseUrl,
      INTERNAL_ACCESS_KEY: cs.internalAccessKey,
      SERVICE_CODE: tenant.serviceCode,
      SERVICE_ACCESS_KEY: tenant.accessKey,
      APP_ORIGIN: ORIGIN,
      FRONT_DOOR_KEYS: DOOR,
      BODY_ENCODING: 'off',
      ENV_NAME: 'local',
    };
    const handler = createLambdaHandler(env, {
      logger: { stream: { write: (line: string) => void lines.push(JSON.parse(line) as never) } },
      deadline: { fetch: store.send, clock: () => 1_000_000 },
    });
    // The host has the margin and 30 ms left: the budget is 30 ms, not the function's 8 s. The clock
    // stands still, so the budget is whole when the call is sent, whatever the machine's speed.
    const context = {
      callbackWaitsForEmptyEventLoop: false,
      getRemainingTimeInMillis: () => BUDGET_MARGIN_MS + 30,
    };

    const answered = await handler(event(ROUTES.config), context);

    expect(answered.statusCode).toBe(503);
    expect(JSON.parse(answered.body)).toEqual({ error: 'Service unavailable' });
    expect(store.seen.cut).toBe(1);
    expect(JSON.stringify(lines.filter((line) => line.msg === 'request failed'))).toMatch(/budget/);
  });
});
