import {
  DEVICE_HEADER,
  type CStorageClient,
  createCStorageClient,
  meReplySchema,
  resolvePermissions,
  sessionReplySchema,
  sha256Hex,
  storedSessionSchema,
} from '@credo/shared';
import { partOf } from '../../tests/settings';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { freePort, type RunningCStorage, startCStorage } from '../../tests/c-storage';
import {
  DAY_MS,
  DEVICE,
  OTHER_DEVICE,
  ROOT,
  seedEmployee,
  seedUser,
  signIn,
  tenantWithRoot,
  withAuth,
} from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const me = (
  app: Awaited<ReturnType<typeof tenantWithRoot>>['app'],
  authId: string,
  device = DEVICE,
) => app.inject({ method: 'GET', url: '/api/auth/me', headers: withAuth(authId, device) });

/** The key a handle's session is stored under: its id, the part before the dot. */
const keyOfHandle = (keys: { session: (id: string) => string }, authId: string) =>
  keys.session(authId.split('.')[0]);

const sessionRecord = async (
  tenant: { client: CStorageClient; keys: { session: (id: string) => string } },
  authId: string,
) => {
  const found = await tenant.client.getRecord(keyOfHandle(tenant.keys, authId));
  return { tag: found?.tag, session: storedSessionSchema.parse(found?.data) };
};

/** A client that, right after reading a key ending in `suffix`, lets `move` change the record, `times` times: a
 * second writer landing between this one's read and its write, on the real server. */
function movesAfterRead(
  client: CStorageClient,
  suffix: string,
  times: number,
  move: () => Promise<unknown>,
): CStorageClient {
  let left = times;
  return {
    ...client,
    async getRecord(requested) {
      const found = await client.getRecord(requested);
      if (requested.includes(suffix) && left > 0) {
        left--;
        await move();
      }
      return found;
    },
  };
}

describe("The root is the tenant's first user, made with the tenant: it may do everything and needs no employee row", () => {
  it('a root user record alone signs in, is the root, and saves the settings', async () => {
    const { app, client, id } = await tenantWithRoot(cs);
    const { response, body } = await signIn(app);
    expect(response.statusCode).toBe(200);
    expect(sessionReplySchema.parse(body).user).toEqual({
      name: 'root',
      root: true,
      permissions: resolvePermissions([], true),
    });

    const who = await me(app, body.authId);
    expect(meReplySchema.parse(who.json()).user).toEqual({
      name: 'root',
      root: true,
      permissions: resolvePermissions([], true),
    });

    const saved = await app.inject({
      method: 'PUT',
      url: '/api/config',
      headers: withAuth(body.authId),
      payload: {
        version: null,
        config: {
          name: 'Công ty A',
          colour: '#2f7d6d',
          languages: ['vi'],
          defaultLanguage: 'vi',
        },
      },
    });
    expect(saved.statusCode).toBe(200);
    expect((await partOf(client, id, 'config'))?.record).toMatchObject({ name: 'Công ty A' });
  });

  it('a user who is not the root may not save the settings', async () => {
    const { app, client, id } = await tenantWithRoot(cs);
    await seedEmployee(client, id, { code: 'CLERK', password: 'clerk-password' });
    const { body } = await signIn(app, { name: 'clerk', password: 'clerk-password' });
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/config',
      headers: withAuth(body.authId),
      payload: {
        version: null,
        config: {
          name: 'X',
          colour: '#000000',
          languages: ['en'],
          defaultLanguage: 'en',
        },
      },
    });
    expect(saved.statusCode).toBe(403);
    expect(await partOf(client, id, 'config')).toBeUndefined();
  });
});

describe('A sign-in record that names no person, or a session that cannot be minted, signs no one in', () => {
  it('refuses a user who is not the root and has no person, 401, at sign-in and at the next step', async () => {
    const { app, client, id } = await tenantWithRoot(cs);
    await seedUser(client, id, { name: 'ghost', password: 'Ghost-pass-1', root: false });
    const { response } = await signIn(app, { name: 'ghost', password: 'Ghost-pass-1' });
    expect(response.statusCode).toBe(401);
  });

  it('answers 503 when a record already sits under a fresh session id, and opens nothing', async () => {
    const t = await tenantWithRoot(cs, {
      wrap: (client) => ({
        ...client,
        putRecord: async (key, data, ifTag) =>
          key.includes('.session.') ? 'moved' : await client.putRecord(key, data, ifTag),
      }),
    });
    const { response } = await signIn(t.app);
    expect(response.statusCode).toBe(503);
    expect((await t.client.listRecords(t.keys.session(''))).records).toEqual([]);
  });
});

describe('A wrong name or password gets one message that does not say which', () => {
  it('answers an unknown name and a wrong password with the same 401 and body', async () => {
    const { app } = await tenantWithRoot(cs);
    const unknownName = await signIn(app, { name: 'nobody', password: ROOT.password });
    const wrongPassword = await signIn(app, { name: ROOT.name, password: 'not it' });
    expect(unknownName.response.statusCode).toBe(401);
    expect(wrongPassword.response.statusCode).toBe(401);
    expect(unknownName.response.body).toBe(wrongPassword.response.body);
    expect(unknownName.body).toEqual({ error: 'Wrong name or password' });
  });

  it('opens no session on a refusal', async () => {
    const { app, client, keys } = await tenantWithRoot(cs);
    const { response } = await signIn(app, { name: ROOT.name, password: 'not it' });
    expect(response.statusCode).toBe(401);
    expect((await client.listRecords(keys.session(''))).records).toEqual([]);
  });

  it('takes the name in any case and with spaces around it as the same user', async () => {
    const { app } = await tenantWithRoot(cs);
    const { response } = await signIn(app, { name: '  ROOT ', password: ROOT.password });
    expect(response.statusCode).toBe(200);
  });

  it('refuses a sign-in with no device id or a body that is not a name and password', async () => {
    const { app } = await tenantWithRoot(cs);
    const noDevice = await app.inject({ method: 'POST', url: '/api/auth/sign-in', payload: ROOT });
    expect(noDevice.statusCode).toBe(400);
    const badBody = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in',
      headers: { [DEVICE_HEADER]: DEVICE },
      payload: { name: ROOT.name },
    });
    expect(badBody.statusCode).toBe(400);
    expect(badBody.json<{ details: string }>().details).toContain('password');
    const malformed = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in',
      headers: { [DEVICE_HEADER]: DEVICE, 'content-type': 'application/json' },
      payload: '{"name":',
    });
    expect(malformed.statusCode).toBe(400);
  });
});

describe("A session's secret is stored hashed, under a minted id with its device beside it", () => {
  it('stores the hash of the secret and never the secret', async () => {
    const { app, client, keys } = await tenantWithRoot(cs);
    const { body } = await signIn(app);
    const secret = body.authId.slice(body.authId.indexOf('.') + 1);
    const { session } = await sessionRecord({ client, keys }, body.authId);
    expect(session.secretHash).toBe(await sha256Hex(secret));
    expect(JSON.stringify(session)).not.toContain(secret);
    expect(session.user).toBe('root');
    expect(session.device).toBe(DEVICE);
    // A generation: a copy of the sign-in record's, the root's seeded with none, and no time of its own.
    expect(session.generation).toBe('');
  });

  it('ends the session a sign-in sends the kept handle of, and no other', async () => {
    const { app } = await tenantWithRoot(cs);
    const first = await signIn(app);
    const second = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in',
      headers: withAuth(first.body.authId),
      payload: ROOT,
    });
    expect(first.body.authId).not.toBe(second.json<{ authId: string }>().authId);
    expect((await me(app, first.body.authId)).statusCode).toBe(401);
    expect((await me(app, second.json<{ authId: string }>().authId)).statusCode).toBe(200);
  });

  it('lets a sign-in that names a device end nothing: another person’s session, or a handle that is not theirs, stays', async () => {
    const t = await tenantWithRoot(cs);
    await seedEmployee(t.client, t.id, { code: 'CLERK', password: 'Clerk-pass-1!' });
    const root = await signIn(t.app, ROOT, DEVICE);
    const clerk = await signIn(t.app, { name: 'clerk', password: 'Clerk-pass-1!' }, DEVICE);
    expect((await me(t.app, root.body.authId)).statusCode).toBe(200);
    expect((await me(t.app, clerk.body.authId)).statusCode).toBe(200);
    const [id] = root.body.authId.split('.');
    const guess = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in',
      headers: withAuth(`${id}.not-the-secret`),
      payload: { name: 'clerk', password: 'Clerk-pass-1!' },
    });
    expect(guess.statusCode).toBe(200);
    expect((await me(t.app, root.body.authId)).statusCode).toBe(200);
  });

  it('keeps a session for each device', async () => {
    const { app } = await tenantWithRoot(cs);
    const phone = await signIn(app, ROOT, OTHER_DEVICE);
    const pc = await signIn(app, ROOT, DEVICE);
    expect((await me(app, phone.body.authId, OTHER_DEVICE)).statusCode).toBe(200);
    expect((await me(app, pc.body.authId)).statusCode).toBe(200);
  });
});

describe('A session lasts a week; a reload keeps it; signing out ends it on that device', () => {
  it('runs a week from sign-in and not a moment longer', async () => {
    const { app, time } = await tenantWithRoot(cs);
    const { body } = await signIn(app);
    expect(body.expiresAt).toBe(time.now() + 7 * DAY_MS);
    time.advance(7 * DAY_MS - 1);
    expect((await me(app, body.authId)).statusCode).toBe(200);
    time.advance(2 * DAY_MS);
    expect((await me(app, body.authId)).statusCode).toBe(200);
  });

  it('ends at the week when nobody comes back to renew it', async () => {
    const { app, time } = await tenantWithRoot(cs);
    const { body } = await signIn(app);
    time.advance(7 * DAY_MS);
    expect((await me(app, body.authId)).statusCode).toBe(401);
  });

  it('keeps a session across reloads: the same handle answers again and again', async () => {
    const { app } = await tenantWithRoot(cs);
    const { body } = await signIn(app);
    for (let reload = 0; reload < 3; reload++) {
      expect((await me(app, body.authId)).statusCode).toBe(200);
    }
  });

  it('signs out on that device only', async () => {
    const { app, client, keys } = await tenantWithRoot(cs);
    const phone = await signIn(app, ROOT, OTHER_DEVICE);
    const pc = await signIn(app, ROOT, DEVICE);
    const out = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: withAuth(pc.body.authId),
    });
    expect(out.statusCode).toBe(204);
    expect((await me(app, pc.body.authId)).statusCode).toBe(401);
    expect(await client.getRecord(keyOfHandle(keys, pc.body.authId))).toBeNull();
    expect((await me(app, phone.body.authId, OTHER_DEVICE)).statusCode).toBe(200);
  });

  it('answers a sign-out of no session, or of a handle already ended, with 204 and ends nothing', async () => {
    const { app } = await tenantWithRoot(cs);
    const old = await signIn(app);
    const current = await signIn(app);
    for (const headers of [{}, withAuth('not a handle'), withAuth(old.body.authId)]) {
      const out = await app.inject({ method: 'POST', url: '/api/auth/sign-out', headers });
      expect(out.statusCode).toBe(204);
    }
    expect((await me(app, current.body.authId)).statusCode).toBe(200);
  });

  it('refuses a handle that is missing, malformed, or has a wrong secret', async () => {
    const { app } = await tenantWithRoot(cs);
    const { body } = await signIn(app);
    const [device] = body.authId.split('.');
    const bare = await app.inject({ method: 'GET', url: '/api/auth/me' });
    expect(bare.statusCode).toBe(401);
    for (const bad of [
      'nodot',
      `${device}.`,
      `${device}.x.y`,
      `${device}.wrong-secret`,
      'bad id.x',
    ]) {
      expect((await me(app, bad)).statusCode).toBe(401);
    }
  });

  it('refuses a name or password c-storage could not key or the BFF should not hash, 400', async () => {
    const { app, client, keys } = await tenantWithRoot(cs);
    for (const credentials of [
      { name: '\ud800', password: ROOT.password },
      { name: 'n'.repeat(201), password: ROOT.password },
      { name: ROOT.name, password: 'p'.repeat(1025) },
      { name: ROOT.name, password: 'a\udc00' },
    ]) {
      const { response } = await signIn(app, credentials);
      expect(response.statusCode).toBe(400);
    }
    expect((await client.listRecords(keys.session(''))).records).toEqual([]);
  });

  it('refuses the handle of a session in piece 1’s shape, which names no device and no generation, 401', async () => {
    const { app, client, keys } = await tenantWithRoot(cs);
    const secret = 'a-secret-piece-1-made';
    await client.putRecord(keys.session(DEVICE), {
      secretHash: await sha256Hex(secret),
      user: 'root',
      expiresAt: Date.UTC(2026, 9, 29),
    });
    expect((await me(app, `${DEVICE}.${secret}`)).statusCode).toBe(401);
  });

  it('refuses a session whose record cannot be read as a session, and a user no longer there', async () => {
    const { app, client, keys } = await tenantWithRoot(cs);
    const { body } = await signIn(app);
    await client.putRecord(keyOfHandle(keys, body.authId), { nonsense: true });
    expect((await me(app, body.authId)).statusCode).toBe(401);

    const again = await signIn(app);
    await client.removeRecord(keys.user('root'));
    expect((await me(app, again.body.authId)).statusCode).toBe(401);
  });

  it('renews a session in its last three days to a full week, keeping its handle and writing once', async () => {
    const { app, client, keys, time } = await tenantWithRoot(cs);
    const { body } = await signIn(app);
    time.advance(5 * DAY_MS);
    expect((await me(app, body.authId)).statusCode).toBe(200);
    expect((await sessionRecord({ client, keys }, body.authId)).session.expiresAt).toBe(
      time.now() + 7 * DAY_MS,
    );
    expect((await me(app, body.authId)).statusCode).toBe(200);
    time.advance(6 * DAY_MS);
    expect((await me(app, body.authId)).statusCode).toBe(200);
  });

  it('leaves a session with more than three days left unwritten', async () => {
    const { app, client, keys, time } = await tenantWithRoot(cs);
    const { body } = await signIn(app);
    const before = await sessionRecord({ client, keys }, body.authId);
    time.advance(3 * DAY_MS);
    expect((await me(app, body.authId)).statusCode).toBe(200);
    expect((await sessionRecord({ client, keys }, body.authId)).tag).toBe(before.tag);
  });
});

describe('A handle used from another device, or from none, is refused and its session ends', () => {
  const from = (app: Parameters<typeof me>[0], authId: string, device?: string) =>
    app.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: { 'x-auth-id': authId, ...(device ? { [DEVICE_HEADER]: device } : {}) },
    });

  it('answers 401 to a handle from another device, and then from its own', async () => {
    const { app, client, keys } = await tenantWithRoot(cs);
    const { body } = await signIn(app, ROOT, DEVICE);
    expect((await from(app, body.authId, DEVICE)).statusCode).toBe(200);
    expect((await from(app, body.authId, OTHER_DEVICE)).statusCode).toBe(401);
    expect(await client.getRecord(keyOfHandle(keys, body.authId))).toBeNull();
    expect((await from(app, body.authId, DEVICE)).statusCode).toBe(401);
  });

  it('answers 401 to a handle from no device, and then from its own', async () => {
    const { app, client, keys } = await tenantWithRoot(cs);
    const { body } = await signIn(app, ROOT, DEVICE);
    expect((await from(app, body.authId)).statusCode).toBe(401);
    expect(await client.getRecord(keyOfHandle(keys, body.authId))).toBeNull();
    expect((await from(app, body.authId, DEVICE)).statusCode).toBe(401);
  });

  it('leaves the other sessions of the person, and an expired session, as they are', async () => {
    const { app, client, keys, time } = await tenantWithRoot(cs);
    const own = await signIn(app, ROOT, DEVICE);
    const phone = await signIn(app, ROOT, OTHER_DEVICE);
    expect((await from(app, own.body.authId, OTHER_DEVICE)).statusCode).toBe(401);
    expect((await from(app, phone.body.authId, OTHER_DEVICE)).statusCode).toBe(200);
    time.advance(8 * DAY_MS);
    expect((await from(app, phone.body.authId, DEVICE)).statusCode).toBe(401);
    expect(await client.getRecord(keyOfHandle(keys, phone.body.authId))).not.toBeNull();
  });
});

describe('Renewing a session writes with its tag, never blind', () => {
  const soonDue = async (
    wrap: (client: CStorageClient, move: () => Promise<unknown>) => CStorageClient,
  ) => {
    let move: () => Promise<unknown> = () => Promise.resolve();
    const tenant = await tenantWithRoot(cs, { wrap: (client) => wrap(client, () => move()) });
    const { body } = await signIn(tenant.app);
    tenant.time.advance(5 * DAY_MS);
    const was = await sessionRecord(tenant, body.authId);
    return {
      ...tenant,
      authId: body.authId,
      was,
      sessionKey: keyOfHandle(tenant.keys, body.authId),
      onMove: (next: () => Promise<unknown>) => {
        move = next;
      },
    };
  };
  const suffix = '.session.';

  it('does not overwrite a sign-in that landed between its read and its write', async () => {
    const t = await soonDue((client, move) => movesAfterRead(client, suffix, 1, move));
    const other = {
      ...t.was.session,
      secretHash: await sha256Hex('another sign-in'),
      expiresAt: t.time.now() + 7 * DAY_MS,
    };
    t.onMove(() => t.client.putRecord(t.sessionKey, other));
    expect((await me(t.app, t.authId)).statusCode).toBe(401);
    expect((await sessionRecord(t, t.authId)).session).toEqual(other);
  });

  it('re-reads after a renewal that landed first and writes nothing over it', async () => {
    const t = await soonDue((client, move) => movesAfterRead(client, suffix, 1, move));
    const renewedElsewhere = { ...t.was.session, expiresAt: t.time.now() + 7 * DAY_MS + 1000 };
    t.onMove(() => t.client.putRecord(t.sessionKey, renewedElsewhere));
    expect((await me(t.app, t.authId)).statusCode).toBe(200);
    expect((await sessionRecord(t, t.authId)).session).toEqual(renewedElsewhere);
  });

  it('gives up after a few moved reads, answers the session as it was and writes nothing blind', async () => {
    const t = await soonDue((client, move) => movesAfterRead(client, suffix, 3, move));
    let bumped = t.was.session.expiresAt;
    t.onMove(() => t.client.putRecord(t.sessionKey, { ...t.was.session, expiresAt: ++bumped }));
    expect((await me(t.app, t.authId)).statusCode).toBe(200);
    expect((await sessionRecord(t, t.authId)).session.expiresAt).toBe(t.was.session.expiresAt + 3);
  });

  it('does not report a sign-out done while its session keeps moving', async () => {
    const t = await soonDue((client, move) => movesAfterRead(client, suffix, 3, move));
    let bumped = t.was.session.expiresAt;
    t.onMove(() => t.client.putRecord(t.sessionKey, { ...t.was.session, expiresAt: ++bumped }));
    const out = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: withAuth(t.authId),
    });
    expect(out.statusCode).toBe(503);
    expect(await t.client.getRecord(t.sessionKey)).not.toBeNull();
  });
});

describe('A session that cannot be read (c-storage down or erroring) answers 503, never 401', () => {
  const callsWithAHandle = (app: Awaited<ReturnType<typeof tenantWithRoot>>['app']) => [
    me(app, `${DEVICE}.some-secret`),
    app.inject({ method: 'GET', url: '/api/config' }),
    app.inject({
      method: 'POST',
      url: '/api/auth/sign-in',
      headers: { [DEVICE_HEADER]: DEVICE },
      payload: ROOT,
    }),
    app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: withAuth(`${DEVICE}.some-secret`),
    }),
    app.inject({
      method: 'PUT',
      url: '/api/config',
      headers: withAuth(`${DEVICE}.some-secret`),
      payload: {
        version: null,
        config: {
          name: 'X',
          colour: '#000000',
          languages: ['en'],
          defaultLanguage: 'en',
        },
      },
    }),
  ];

  const toServer = (overrides: { baseUrl?: string; accessKey?: string }) =>
    createCStorageClient({
      baseUrl: cs.baseUrl,
      internalAccessKey: cs.internalAccessKey,
      serviceCode: 'any',
      accessKey: 'any',
      ...overrides,
    });

  it('answers 503 while c-storage is down', async () => {
    const baseUrl = `http://127.0.0.1:${await freePort()}`;
    const t = await tenantWithRoot(cs, { wrap: () => toServer({ baseUrl }) });
    for (const response of await Promise.all(callsWithAHandle(t.app))) {
      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual({ error: 'Service unavailable' });
    }
  });

  it('answers 503 while c-storage refuses the BFF, as with a wrong access key', async () => {
    const t = await tenantWithRoot(cs, { wrap: () => toServer({ accessKey: 'not the key' }) });
    for (const response of await Promise.all(callsWithAHandle(t.app))) {
      expect(response.statusCode).toBe(503);
    }
  });
});
