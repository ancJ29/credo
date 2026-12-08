import { randomBytes } from 'node:crypto';
import {
  DEVICE_HEADER,
  type BodyEncoding,
  type CStorageClient,
  employeeDocSchema,
  PLAIN_ROUTES,
  ROUTES,
  scramble,
  scrambleJson,
  TUNNEL_TYPE,
  tunnelAnswerSchema,
  type TunnelRequest,
  unscrambleJson,
} from '@credo/shared';
import type { RouteOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { DEVICE, ROOT, seedSettings, tenantWithRoot } from '../../tests/tenant';
import { buildApp } from '../app';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Injecting = {
  inject: (options: {
    method: 'POST';
    url: string;
    headers?: Record<string, string>;
    payload?: string | Buffer;
  }) => Promise<{ statusCode: number; headers: Record<string, unknown>; rawPayload: Buffer }>;
};

/** A call sent through the tunnel as a page sends it, and its answer opened. */
async function tunnelled(
  app: Injecting,
  call: TunnelRequest,
  headers: Record<string, string> = {},
) {
  const sealed = await scrambleJson(call, randomBytes(16));
  const reply = await app.inject({
    method: 'POST',
    url: ROUTES.request,
    headers: { 'content-type': TUNNEL_TYPE, ...headers },
    payload: Buffer.from(sealed),
  });
  const opened = await unscrambleJson(reply.rawPayload);
  return { reply, answer: opened === undefined ? null : tunnelAnswerSchema.parse(opened) };
}

/** A company whose BFF is `on` or `off`, its root signed in through the tunnel (a plain sign-in
 * would be a 406), and the calls it makes as a page does, every one through the tunnel. */
async function through(
  bodyEncoding: BodyEncoding,
  activity?: ReturnType<typeof recordingActivity>,
) {
  const t = await tenantWithRoot(cs, {
    bodyEncoding,
    ...(activity ? { activity: activity.client } : {}),
  });
  const base = { 'x-client-code': t.code, [DEVICE_HEADER]: DEVICE };
  const call = async (
    method: TunnelRequest['method'],
    path: string,
    body?: unknown,
    headers: Record<string, string> = base,
  ) => {
    const { answer } = await tunnelled(t.app, { method, path, headers, body });
    return { status: answer!.status, json: JSON.parse(answer!.text || 'null') as unknown };
  };
  const signedIn = await call('POST', ROUTES.signIn, ROOT);
  const authId = (signedIn.json as { authId: string }).authId;
  const as = { ...base, 'x-auth-id': authId };
  return {
    ...t,
    base,
    signedIn,
    as,
    get: (path: string) => call('GET', path, undefined, as),
    send: (method: 'POST' | 'PUT', path: string, body: unknown) => call(method, path, body, as),
  };
}

describe('A tunnelled call is compared on its inner device', () => {
  it('refuses a handle sent under another inner device, or none, and ends its session', async () => {
    const t = await through('on');
    const other = { ...t.as, [DEVICE_HEADER]: 'device-bbbb-0002' };
    expect((await t.get('/api/auth/me')).status).toBe(200);
    const refused = await tunnelled(t.app, {
      method: 'GET',
      path: '/api/auth/me',
      headers: other,
    });
    expect(refused.answer!.status).toBe(401);
    expect((await t.get('/api/auth/me')).status).toBe(401);

    const again = await through('on');
    const none = await tunnelled(again.app, {
      method: 'GET',
      path: '/api/auth/me',
      headers: { 'x-client-code': again.code, 'x-auth-id': again.as['x-auth-id'] },
    });
    expect(none.answer!.status).toBe(401);
    expect((await again.get('/api/auth/me')).status).toBe(401);
  });
});

describe('With the encoding on, a plain call is refused and a tunnelled one is answered', () => {
  it('answers a plain call to /api/ with 406, an unknown path with its 404 and a forged mark with 406', async () => {
    const t = await through('on');
    expect(t.signedIn.status).toBe(200);
    const plain = await t.app.inject({ method: 'GET', url: '/api/auth/me', headers: t.as });
    expect(plain.statusCode).toBe(406);
    expect(plain.json()).toEqual({ error: 'Not acceptable' });
    expect(
      (await t.app.inject({ method: 'GET', url: '/api/no-such-route', headers: t.as })).statusCode,
    ).toBe(404);
    for (const forged of ['', 'not-the-mark']) {
      const refused = await t.app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: { ...t.as, 'x-tunnel-mark': forged },
      });
      expect(refused.statusCode).toBe(406);
    }
  });

  it('answers the same call through the tunnel sealed, with the status and the body it has plain', async () => {
    const t = await through('on');
    const { reply, answer } = await tunnelled(t.app, {
      method: 'GET',
      path: '/api/auth/me',
      headers: t.as,
    });
    expect(reply.statusCode).toBe(200);
    expect(reply.headers['content-type']).toBe(TUNNEL_TYPE);
    expect(reply.headers['cache-control']).toBe('no-store');
    expect(reply.rawPayload.toString('latin1')).not.toContain('root');
    expect(answer?.status).toBe(200);
    expect(answer?.type).toContain('application/json');
    expect(JSON.parse(answer!.text)).toMatchObject({ user: { name: 'root', root: true } });
  });

  it('answers the picture and the manifest plain', async () => {
    const t = await through('on');
    await seedSettings(t.client, t.id);
    const manifest = await t.app.inject({ method: 'GET', url: `${ROUTES.manifest}/${t.code}` });
    expect(manifest.statusCode).toBe(200);
    expect(manifest.headers['content-type']).toContain('application/manifest+json');
    const picture = await t.app.inject({
      method: 'GET',
      url: `${ROUTES.pictures}/${t.code}/app-icon`,
    });
    expect(picture.statusCode).toBe(200);
  });

  it('refuses to carry a picture’s bytes: a sealed GET of one is a sealed 500 naming its type, and JSON and text go as before', async () => {
    const t = await through('on');
    await seedSettings(t.client, t.id);
    const picture = await t.get(`${ROUTES.pictures}/${t.code}/app-icon`);
    expect(picture.status).toBe(500);
    expect(picture.json).toEqual({ error: 'The tunnel does not carry image/png' });
    const manifest = await t.get(`${ROUTES.manifest}/${t.code}`);
    expect(manifest.status).toBe(200);
    expect((await t.get('/api/auth/me')).status).toBe(200);
    const text = await tunnelled(t.app, {
      method: 'GET',
      path: '/api/auth/me',
      headers: t.as,
    });
    expect(text.answer?.type).toContain('application/json');
  });

  it('writes the audit entry of a tunnelled save, and a call that carries no body goes in as one', async () => {
    const activity = recordingActivity();
    const t = await through('on', activity);
    const added = await t.send('POST', '/api/employees', personCalls.body());
    expect(added.status).toBe(201);
    const doc = employeeDocSchema.parse(
      (
        await t.get(
          `/api/employees/${(added.json as { employee: { employee: { id: string } } }).employee.employee.id}`,
        )
      ).json,
    );
    expect(activity.entries.map((entry) => entry.action)).toContain('employee.create');
    expect(activity.entries.find((entry) => entry.action === 'employee.create')?.targetId).toBe(
      doc.employee.id,
    );
  });
});

describe('A tunnelled call answers what it answers plain', () => {
  it('answers a 200, a 401, a 404 and a 409 with its current exactly as the plain call does, the BFF being off', async () => {
    const t = await staffTenant(cs);
    const added = await personCalls.added(t.rootCall);
    const id = added.employee.employee.id;
    const headers = { 'x-client-code': t.code, [DEVICE_HEADER]: DEVICE, 'x-auth-id': t.root };
    const save = (version: string, name: string, as: Record<string, string>) => ({
      method: 'PUT' as const,
      path: `/api/employees/${id}`,
      headers: as,
      body: { version, name, extra: {} },
    });
    const moved = await t.rootCall.send('PUT', `/api/employees/${id}`, {
      version: added.employee.version,
      name: 'Saved by another',
      extra: {},
    });
    expect(moved.statusCode).toBe(200);

    const calls: TunnelRequest[] = [
      { method: 'GET', path: '/api/auth/me', headers },
      { method: 'GET', path: '/api/auth/me', headers: { 'x-client-code': t.code } },
      { method: 'GET', path: '/api/employees/not-an-id', headers },
      save(added.employee.version, 'From the old page', headers),
    ];
    const statuses: number[] = [];
    for (const call of calls) {
      const plain = await t.app.inject({
        method: call.method,
        url: call.path,
        headers: call.headers,
        ...(call.body === undefined ? {} : { payload: call.body as object }),
      });
      const { answer } = await tunnelled(t.app, call);
      statuses.push(plain.statusCode);
      expect(answer?.status).toBe(plain.statusCode);
      expect(JSON.parse(answer!.text)).toEqual(plain.json());
    }
    expect(statuses).toEqual([200, 401, 404, 409]);
  });

  it('refuses a body that does not open, is no bytes, or holds a nested tunnel, each with a plain 400', async () => {
    const t = await staffTenant(cs);
    const send = (options: object) =>
      t.app.inject({ method: 'POST', url: ROUTES.request, ...options });
    const valid = await scrambleJson(
      { method: 'GET', path: '/api/config', headers: {} },
      randomBytes(16),
    );
    const changed = Buffer.from(valid);
    changed[20] = changed[20] ^ 1;
    for (const options of [
      { headers: { 'content-type': TUNNEL_TYPE }, payload: changed },
      { headers: { 'content-type': TUNNEL_TYPE }, payload: Buffer.from('short') },
      { headers: { 'content-type': 'application/json' }, payload: { method: 'GET' } },
      { payload: undefined },
    ]) {
      const refused = await send(options);
      expect(refused.statusCode).toBe(400);
      expect(refused.json()).toEqual({ error: 'Bad request' });
    }
    for (const path of [ROUTES.request, '/api/request?again=1', 'https://elsewhere.test/api/x']) {
      const { reply } = await tunnelled(t.app, { method: 'GET', path, headers: {} });
      expect(reply.statusCode, path).toBe(400);
    }
    const sealedNonJson = await scramble(Buffer.from('not json'), randomBytes(16));
    const refused = await send({
      headers: { 'content-type': TUNNEL_TYPE },
      payload: Buffer.from(sealedNonJson),
    });
    expect(refused.statusCode).toBe(400);
  });
});

describe('The tunnel makes the inner call as the outer one was made', () => {
  /** An app that holds one probe route, which says what reached it. */
  function probed(bodyEncoding: BodyEncoding) {
    const app = buildApp({
      storage: {} as CStorageClient,
      now: () => 0,
      origin: 'http://localhost',
      serviceKey: 'k',
      logger: false,
      bodyEncoding,
    });
    app.post('/api/probe', (request) => ({
      headers: request.headers,
      length: JSON.stringify(request.body).length,
      method: request.method,
    }));
    app.delete('/api/probe', (_request, reply) => reply.code(204).send());
    return app;
  }

  it('answers a call with no body and no type as it is: a status alone', async () => {
    const app = probed('on');
    const { answer } = await tunnelled(app, { method: 'DELETE', path: '/api/probe', headers: {} });
    expect(answer).toEqual({ status: 204, type: null, text: '' });
    await app.close();
  });

  it('carries the door’s key and the browser’s name inside, the three call headers, and no other header', async () => {
    const app = probed('on');
    const { answer } = await tunnelled(
      app,
      { method: 'POST', path: '/api/probe', headers: { [DEVICE_HEADER]: 'd1' }, body: { a: 1 } },
      { 'x-front-door-key': 'door', 'user-agent': 'A Browser', 'x-other': 'no' },
    );
    expect(answer?.status).toBe(200);
    const inner = (JSON.parse(answer!.text) as { headers: Record<string, string> }).headers;
    expect(inner['x-front-door-key']).toBe('door');
    expect(inner['user-agent']).toBe('A Browser');
    expect(inner[DEVICE_HEADER]).toBe('d1');
    expect(inner['x-other']).toBeUndefined();
    expect(inner['content-type']).toBe('application/json');
    await app.close();
  });

  it('takes a call of the plain size: a body of a mebibyte of JSON fits the tunnel as it fits plain', async () => {
    const app = probed('off');
    const body = { text: 'x'.repeat(1_048_576 - 11) };
    expect(JSON.stringify(body).length).toBe(1_048_576);
    const { answer } = await tunnelled(app, {
      method: 'POST',
      path: '/api/probe',
      headers: {},
      body,
    });
    expect(answer?.status).toBe(200);
    expect((JSON.parse(answer!.text) as { length: number }).length).toBe(1_048_576);
    await app.close();
  });
});

describe('The plain list names routes the BFF registers', () => {
  it('lists only routes that are registered, by their method and pattern', () => {
    const routes: RouteOptions[] = [];
    buildApp({
      storage: {} as CStorageClient,
      now: () => 0,
      origin: 'http://localhost',
      serviceKey: 'k',
      logger: false,
      onRoute: (route) => routes.push(route),
    });
    const registered = routes.flatMap((route) =>
      [route.method].flat().map((method) => `${method} ${route.url}`),
    );
    for (const plain of PLAIN_ROUTES) {
      expect(registered, plain.url).toContain(`${plain.method} ${plain.url}`);
    }
  });
});
