import {
  baseSetup,
  DEVICE_HEADER,
  CREDO_COLOUR,
  resolvePermissions,
  type CStorageClient,
  CStorageError,
  configDocSchema,
  clientListReplySchema,
  createClientReplySchema,
  openAnswer,
  recordKeys,
  sessionReplySchema,
  storedClientSchema,
  storedUserSchema,
  scrambleJson,
  TUNNEL_TYPE,
  passwordIsValid,
  STARTING_SHOWN,
} from '@credo/shared';
import { partOf } from '../../tests/settings';
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { bffOn, DAY_MS, DEVICE, scoped, seedTenant, signIn, withAuth } from '../../tests/tenant';
import { joinedOperator, session, signInWith } from '../../tests/operator';
import { createClient } from '../records/clients';
import { verifyPassword } from '../calling/password';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Options = Parameters<typeof bffOn>[1];

/** The BFF with nobody signed in. */
const withOperator = async (options: Options = {}) => await bffOn(cs, options);

async function signedInOperator(options: Options = {}) {
  const t = await bffOn(cs, options);
  const op = await joinedOperator(t);
  const held = { authId: op.authId };
  const make = async (payload: object, headers: Record<string, string> = withAuth(held.authId)) =>
    await t.app.inject({ method: 'POST', url: '/api/operator/clients', headers, payload });
  /** Signs in again with the passkey: a day passes in some tests, and a sign-in lasts an hour. */
  const signInAgain = async () => {
    held.authId = session((await signInWith(t, op.authenticator)).sent).authId;
  };
  return {
    ...t,
    get authId() {
      return held.authId;
    },
    make,
    signInAgain,
    operator: op,
  };
}

const acme = { code: 'acme', name: 'Acme Trading', ownerName: 'Nguyễn Thị Hoa' };

describe('The operator’s handle used from another device, or from none, is refused and its session ends', () => {
  const clients = (
    t: Awaited<ReturnType<typeof signedInOperator>>,
    authId: string,
    device?: string,
  ) =>
    t.app.inject({
      method: 'GET',
      url: '/api/operator/clients',
      headers: { 'x-auth-id': authId, ...(device ? { [DEVICE_HEADER]: device } : {}) },
    });

  it('answers 401 to a handle from another device, and then from its own', async () => {
    const t = await signedInOperator();
    expect((await clients(t, t.authId, DEVICE)).statusCode).toBe(200);
    expect((await clients(t, t.authId, 'device-bbbb-0002')).statusCode).toBe(401);
    expect((await clients(t, t.authId, DEVICE)).statusCode).toBe(401);
  });

  it('answers 401 to a handle from no device, and then from its own', async () => {
    const t = await signedInOperator();
    expect((await clients(t, t.authId)).statusCode).toBe(401);
    expect((await clients(t, t.authId, DEVICE)).statusCode).toBe(401);
  });
});

describe('A client’s sign-in is no operator’s, and an operator’s handle opens no client', () => {
  it('opens no client: its handle is no client’s, whatever code is sent', async () => {
    const t = await signedInOperator();
    await seedTenant(t.client, 'acme');
    const acmeApp = scoped(t.app, 'acme');
    const me = await acmeApp.inject({
      method: 'GET',
      url: '/api/auth/me',
      headers: withAuth(t.authId),
    });
    expect(me.statusCode).toBe(401);
    const save = await acmeApp.inject({
      method: 'PUT',
      url: '/api/config',
      headers: withAuth(t.authId),
      payload: { version: null, config: {} },
    });
    expect(save.statusCode).toBe(401);
  });

  it('is not opened by a client root’s handle', async () => {
    const t = await withOperator();
    await seedTenant(t.client, 'acme');
    const root = await signIn(scoped(t.app, 'acme'));
    const me = await t.app.inject({
      method: 'GET',
      url: '/api/operator/me',
      headers: withAuth(root.body.authId),
    });
    expect(me.statusCode).toBe(401);
  });
});

describe('An operator route without the operator’s session is a 401, and a client’s session is not one', () => {
  it('refuses me, make-a-client and the list with no handle, a made-up one, and a client root’s', async () => {
    const t = await withOperator();
    await seedTenant(t.client, 'other-co');
    const root = await signIn(scoped(t.app, 'other-co'));
    const handles = [undefined, `${DEVICE}.made-up`, root.body.authId];
    for (const handle of handles) {
      const headers = handle ? withAuth(handle) : {};
      const me = await t.app.inject({ method: 'GET', url: '/api/operator/me', headers });
      const make = await t.app.inject({
        method: 'POST',
        url: '/api/operator/clients',
        headers,
        payload: acme,
      });
      const list = await t.app.inject({ method: 'GET', url: '/api/operator/clients', headers });
      expect([me.statusCode, make.statusCode, list.statusCode]).toEqual([401, 401, 401]);
      expect(list.body).not.toContain('other-co');
    }
    expect(await t.client.getRecord(recordKeys.client(acme.code))).toBeNull();
  });
});

describe('The operator makes a client from a code and the company’s name, and is shown its link, root and password once', () => {
  it('answers the link’s path, the root’s name and a first password that signs the root in', async () => {
    const t = await signedInOperator();
    const made = await t.make({
      code: 'acme',
      name: '  Acme Trading ',
      ownerName: 'Nguyễn Thị Hoa',
    });
    expect(made.statusCode).toBe(201);
    const reply = createClientReplySchema.parse(made.json());
    expect(reply.link).toBe('/login?client-code=acme');
    expect(reply.rootName).toBe('root');
    expect(passwordIsValid(reply.password)).toBe(true);

    const signedIn = await signIn(scoped(t.app, 'acme'), {
      name: reply.rootName,
      password: reply.password,
    });
    // 16: the company opens with code + password alone
    const door = await scoped(t.app, 'acme').inject({
      method: 'GET',
      url: '/api/auth/methods',
      headers: { [DEVICE_HEADER]: DEVICE },
    });
    expect(door.json()).toEqual({ code: true, email: false, qr: true, passkey: false });
    expect(signedIn.response.statusCode).toBe(200);
    // The owner is the company's first person: the root's answer is hers.
    expect(sessionReplySchema.parse(signedIn.body).user).toEqual({
      name: 'Nguyễn Thị Hoa',
      root: true,
      permissions: resolvePermissions([], true),
      person: expect.any(String) as string,
    });
    const index = storedClientSchema.parse((await t.client.getRecord('client.acme'))?.data);
    expect(index.name).toBe('Acme Trading');
    // the company starts with the layer every person has, payments off, and no department
    const stored = (await partOf(t.client, index.id, 'staff-setup'))?.record as {
      departments: unknown[];
      positions: unknown[];
      base: Record<string, boolean>;
    };
    expect(stored.departments).toEqual([]);
    expect(stored.positions).toEqual([]);
    expect(stored.base).toEqual(baseSetup().base);
    // the company's root may set Branding alone until the operator ticks more, in the same settings record
    expect((await partOf(t.client, index.id, 'settings-shown'))?.record).toEqual(STARTING_SHOWN);
    expect(Object.entries(STARTING_SHOWN).filter(([, on]) => on)).toEqual([['branding', true]]);
  });

  it('writes no ticks for a company the terminal or the data set makes, which has every section open', async () => {
    const t = await signedInOperator();
    const made = await createClient(t.client, { code: 'plain-co', name: 'Plain', madeAt: 1 });
    if (made === 'taken') throw new Error('the code was free');
    expect(await partOf(t.client, made.id, 'settings-shown')).toBeUndefined();
  });

  it('gives each client a first password of its own', async () => {
    const t = await signedInOperator();
    const one = createClientReplySchema.parse((await t.make(acme)).json());
    const two = createClientReplySchema.parse((await t.make({ ...acme, code: 'beta' })).json());
    expect(one.password).not.toBe(two.password);
    expect(passwordIsValid(two.password)).toBe(true);
  });

  it('refuses a code or name that is not the exact form, and writes nothing', async () => {
    const t = await signedInOperator();
    const bodies = [
      { code: 'Acme', name: 'A', ownerName: 'Hoa' },
      { code: 'ab', name: 'A', ownerName: 'Hoa' },
      { code: 'acme', name: '  ', ownerName: 'Hoa' },
      { code: 'acme', name: 'A' },
      { code: 'acme', name: 'A', ownerName: '  ' },
      { code: 'acme' },
      { code: 'acme', name: 'A', ownerName: 'Hoa', extra: 1 },
    ];
    for (const body of bodies) expect((await t.make(body)).statusCode).toBe(400);
    expect(await t.client.getRecord(recordKeys.client('acme'))).toBeNull();
  });
});

describe('A code kept back for the app’s own address is refused as taken, and nothing is written', () => {
  it('answers 409 for operator and www, by the form’s route and by createClient, and writes nothing', async () => {
    let calls: ReturnType<typeof watched>['calls'] = [];
    const t = await signedInOperator({
      wrap: (client) => {
        const w = watched(client);
        calls = w.calls;
        return w.wrapped;
      },
    });
    calls.length = 0;
    for (const code of ['operator', 'www', 'app']) {
      const refused = await t.make({ code, name: 'Kept Back', ownerName: 'Nguyễn Thị Hoa' });
      expect(refused.statusCode, code).toBe(409);
      expect(refused.json(), code).toEqual({ error: 'That code is taken' });
      expect(await createClient(t.client, { code, name: 'Kept Back', madeAt: 1 }), code).toBe(
        'taken',
      );
      expect(await t.client.getRecord(recordKeys.client(code)), code).toBeNull();
    }
    expect(calls.filter((call) => call.op === 'put')).toEqual([]);
  });
});

describe('A code already taken is refused, and the client that holds it is unchanged', () => {
  it('answers 409 and leaves the index, the settings and the root’s password as they were', async () => {
    const t = await signedInOperator();
    const first = createClientReplySchema.parse((await t.make(acme)).json());
    const indexBefore = await t.client.getRecord(recordKeys.client('acme'));
    const id = storedClientSchema.parse(indexBefore?.data).id;
    const keys = recordKeys.tenant(id);
    const configBefore = await partOf(t.client, id, 'config');
    const rootBefore = await t.client.getRecord(keys.user('root'));

    const again = await t.make({ code: 'acme', name: 'Someone Else', ownerName: 'Nguyễn Thị Hoa' });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ error: 'That code is taken' });

    expect(await t.client.getRecord(recordKeys.client('acme'))).toEqual(indexBefore);
    expect(await partOf(t.client, id, 'config')).toEqual(configBefore);
    expect(await t.client.getRecord(keys.user('root'))).toEqual(rootBefore);
    const stillIn = await signIn(scoped(t.app, 'acme'), { name: 'root', password: first.password });
    expect(stillIn.response.statusCode).toBe(200);
  });
});

describe('A new client starts with its name, credo’s colour, no logo and Vietnamese alone, and its root changes them', () => {
  it('serves the starting settings to its link and lets its root save a change over them', async () => {
    const t = await signedInOperator();
    const reply = createClientReplySchema.parse((await t.make(acme)).json());
    const app = scoped(t.app, 'acme');

    const read = await app.inject({ method: 'GET', url: '/api/config' });
    const doc = configDocSchema.parse(read.json());
    expect(doc.pictures).toEqual({
      logo: null,
      'logo-on-colour': null,
      'tab-icon': {
        address: expect.stringMatching(/^\/api\/pictures\/[a-z-]+\/tab-icon\?v=/) as string,
        version: '',
      },
      'app-icon': {
        address: expect.stringMatching(/^\/api\/pictures\/[a-z-]+\/app-icon\?v=/) as string,
        version: '',
      },
    });
    expect(doc.config).toEqual({
      name: 'Acme Trading',
      colour: CREDO_COLOUR,
      whiteHeader: false,
      whiteMenu: false,
      menuIcons: true,
      languages: ['vi'],
      defaultLanguage: 'vi',
      formattedName: '',
      description: '',
      // a company made from now on keeps no inventory and reconciles no day until it turns each on
      stock: false,
      reconcile: false,
    });

    const { body } = await signIn(app, { name: 'root', password: reply.password });
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/config',
      headers: withAuth(body.authId),
      payload: { version: doc.version, config: { ...doc.config, colour: '#112233' } },
    });
    expect(saved.statusCode).toBe(200);
    const after = await app.inject({ method: 'GET', url: '/api/config' });
    expect(configDocSchema.parse(after.json()).config.colour).toBe('#112233');
  });
});

/** Every write and read the BFF makes, in order, and optional hooks to fail or race on one. */
function watched(
  client: CStorageClient,
  hooks: { beforePut?: (key: string) => Promise<void> } = {},
) {
  const calls: { op: 'get' | 'put'; key: string; ifTag?: string | null }[] = [];
  const wrapped: CStorageClient = {
    ...client,
    async getRecord(key) {
      calls.push({ op: 'get', key });
      return await client.getRecord(key);
    },
    async putRecord(key, data, ifTag) {
      calls.push({ op: 'put', key, ifTag });
      await hooks.beforePut?.(key);
      return await client.putRecord(key, data, ifTag);
    },
  };
  return { calls, wrapped };
}

describe('Create writes the tenant’s records before the code’s index, each If-None-Match: *', () => {
  it('writes four records: the settings, the owner’s person, the root’s (her one sign-in), then the index, each only where nothing exists', async () => {
    let calls: ReturnType<typeof watched>['calls'] = [];
    const t = await signedInOperator({
      wrap: (client) => {
        const w = watched(client);
        calls = w.calls;
        return w.wrapped;
      },
    });
    calls.length = 0;
    expect((await t.make(acme)).statusCode).toBe(201);
    const puts = calls.filter((call) => call.op === 'put');
    expect(puts.map((call) => call.key.replace(/tenant\.[^.]+\./, 'tenant.<id>.'))).toEqual([
      'tenant.<id>.settings',
      'tenant.<id>.employees.list',
      'tenant.<id>.user.root',
      'client.acme',
    ]);
    expect(puts.map((call) => call.ifTag)).toEqual(puts.map(() => null));
  });

  it('answers 409 when the code was taken in between, and the rival’s index stands', async () => {
    const rival = { id: newId(), name: 'Rival' };
    const t = await signedInOperator({
      wrap: (client) =>
        watched(client, {
          beforePut: async (key) => {
            if (key === 'client.acme') await client.putRecord(key, rival, null);
          },
        }).wrapped,
    });
    const made = await t.make(acme);
    expect(made.statusCode).toBe(409);
    expect((await t.client.getRecord(recordKeys.client('acme')))?.data).toEqual(rival);
  });

  it('leaves the code free when a write before the index fails, and a retry makes the client', async () => {
    let failing = true;
    const t = await signedInOperator({
      wrap: (client) =>
        watched(client, {
          beforePut: (key) => {
            if (failing && key.endsWith('.user.root')) {
              return Promise.reject(new CStorageError(null, 'c-storage did not answer'));
            }
            return Promise.resolve();
          },
        }).wrapped,
    });
    expect((await t.make(acme)).statusCode).toBe(503);
    expect(await t.client.getRecord(recordKeys.client('acme'))).toBeNull();
    failing = false;
    expect((await t.make(acme)).statusCode).toBe(201);
  });

  it('answers 503 and writes no index when a record already sat under the fresh id', async () => {
    const t = await signedInOperator({
      wrap: (client) => ({
        ...client,
        putRecord: (key, data, ifTag) =>
          Promise.resolve(key.endsWith('.settings') ? 'moved' : client.putRecord(key, data, ifTag)),
      }),
    });
    expect((await t.make(acme)).statusCode).toBe(503);
    expect(await t.client.getRecord(recordKeys.client('acme'))).toBeNull();
  });

  it('writes nothing at all for a code that is taken', async () => {
    let calls: ReturnType<typeof watched>['calls'] = [];
    const t = await signedInOperator({
      wrap: (client) => {
        const w = watched(client);
        calls = w.calls;
        return w.wrapped;
      },
    });
    await t.make(acme);
    calls.length = 0;
    expect((await t.make(acme)).statusCode).toBe(409);
    expect(calls.filter((call) => call.op === 'put')).toEqual([]);
  });
});

describe('A root’s first password is random per client, stored only as its scrypt hash, and in no log line', () => {
  it('stores a hash that verifies the password, and the password nowhere', async () => {
    const t = await signedInOperator();
    const reply = createClientReplySchema.parse((await t.make(acme)).json());
    const id = storedClientSchema.parse((await t.client.getRecord('client.acme'))?.data).id;
    const keys = recordKeys.tenant(id);
    const user = storedUserSchema.parse((await t.client.getRecord(keys.user('root')))?.data);
    expect(user.root).toBe(true);
    expect(user.passwordHash).toMatch(/^scrypt\$/);
    expect(await verifyPassword(reply.password, user.passwordHash as string)).toBe(true);
    for (const key of [keys.settings, keys.user('root'), recordKeys.client('acme')]) {
      expect(JSON.stringify((await t.client.getRecord(key))?.data)).not.toContain(reply.password);
    }
  });

  it('is in no line the BFF logs while it makes the client, nor are the operator’s or the root’s', async () => {
    const lines: string[] = [];
    const t = await signedInOperator({
      logger: { stream: { write: (line: string) => void lines.push(line) } },
    });
    const reply = createClientReplySchema.parse((await t.make(acme)).json());
    await signIn(scoped(t.app, 'acme'), { name: 'root', password: reply.password });
    await signIn(scoped(t.app, 'acme'), { name: 'root', password: 'a wrong password' });
    // The search means something only if the log holds the calls it searches.
    expect(lines.filter((line) => line.includes('/api/operator/clients')).length).toBeGreaterThan(
      0,
    );
    const log = lines.join('\n');
    expect(log).not.toContain(reply.password);
    expect(log).not.toContain('a wrong password');
    expect(log).not.toContain('scrypt$');
  });
});

describe('The operator reads and changes a client’s settings only through its named routes, never sees a root’s password again, and never signs in as one: no route does', () => {
  it('serves exactly these routes, and no other reaches a tenant’s settings, users or sessions', async () => {
    const t = await withOperator();
    await t.app.ready();
    const routes = t.app.printRoutes({ commonPrefix: false, includeHooks: false });
    expect(routes).toBe(
      `${[
        '├── /api/config (GET, HEAD, PUT)',
        '├── /api/copies (POST)',
        '│   ├── /list-fields (GET, HEAD)',
        '│   ├── /staff (GET, HEAD)',
        '│   ├── /stock (GET, HEAD)',
        '│   ├── /customers (GET, HEAD)',
        '│   ├── /closed-days/:day (GET, HEAD)',
        '│   ├── /products (GET, HEAD)',
        '│   ├── /orders/:day (GET, HEAD)',
        '│   ├── /deliveries/:day (GET, HEAD)',
        '│   └── /rounds (GET, HEAD)',
        '├── /api/customer-setup (GET, HEAD, PUT)',
        '├── /api/customers (POST)',
        '│   ├── /import (POST)',
        '│   └── /:id (PUT, DELETE)',
        '│       └── /link (POST, DELETE)',
        '├── /api/manifest/:code (GET, HEAD)',
        '├── /api/pictures/:code|:kind (PUT)',
        '│   └── /:kind (GET, HEAD)',
        '├── /api/product-setup (GET, HEAD, PUT)',
        '├── /api/products (POST)',
        '│   ├── /import (POST)',
        '│   └── /:id (PUT, DELETE)',
        '│       ├── /stock (GET, HEAD)',
        '│       │   └── /received (POST)',
        '│       └── /count (POST)',
        '├── /api/auth/sign-in (POST)',
        '│   └── -qr (POST)',
        '├── /api/auth/sign-out (POST)',
        '├── /api/auth/me (GET, HEAD)',
        '│   ├── thods (GET, HEAD)',
        '│   ├── /photo (GET, HEAD)',
        '│   └── /acts (GET, HEAD)',
        '├── /api/auth/password (PUT, GET, HEAD)',
        '├── /api/auth/passkey/options (POST)',
        '├── /api/auth/passkey/sign-in (POST)',
        '├── /api/auth/passkey/add (POST)',
        '│   └── -options (POST)',
        '├── /api/auth/passkeys (GET, HEAD)',
        '│   └── /:id (DELETE, PUT)',
        '├── /api/auth/qr (POST)',
        '├── /api/operator/passkey/options (POST)',
        '├── /api/operator/passkey/sign-in (POST)',
        '├── /api/operator/passkeys (GET, HEAD, POST)',
        '│   ├── /confirm-options (POST)',
        '│   ├── /options (POST)',
        '│   └── /:id (DELETE, PUT)',
        '├── /api/operator/join (POST)',
        '│   └── /options (POST)',
        '├── /api/operator/sign-out (POST)',
        '├── /api/operator/sign-ups (GET, HEAD)',
        '│   └── /:code (DELETE)',
        '│       └── /approve (POST)',
        '├── /api/operator/services (GET, HEAD)',
        '├── /api/operator/me (GET, HEAD)',
        '├── /api/operator/clients (GET, HEAD, POST)',
        '│   └── /:code (DELETE)',
        '│       ├── /root-password (POST)',
        '│       ├── /staff-switches (GET, HEAD, PUT)',
        '│       ├── /staff-setup (GET, HEAD, PUT)',
        '│       ├── /sign-in-methods (GET, HEAD, PUT)',
        '│       ├── /settings (GET, HEAD, PUT)',
        '│       │   └── -shown (GET, HEAD, PUT)',
        '│       ├── /flow (GET, HEAD, PUT)',
        '│       │   └── /presses (GET, HEAD, PUT)',
        '│       ├── /pictures/:kind (PUT)',
        '│       ├── /product-setup (GET, HEAD, PUT)',
        '│       ├── /customer-setup (GET, HEAD, PUT)',
        '│       ├── /order-fields (GET, HEAD, PUT)',
        '│       ├── /order-setup (GET, HEAD, PUT)',
        '│       ├── /delivery-fields (GET, HEAD, PUT)',
        '│       ├── /delivery-setup (GET, HEAD, PUT)',
        '│       └── /move (POST)',
        '├── /api/operator/operators (GET, HEAD, POST)',
        '│   └── /:id (DELETE)',
        '│       └── /link (POST)',
        '├── /api/operator/owner-phone (POST)',
        '├── /api/operator/boxes (GET, HEAD)',
        '├── /api/order-fields (GET, HEAD, PUT)',
        '├── /api/order-setup (GET, HEAD, PUT)',
        '├── /api/orders (POST)',
        '│   └── /:id (PUT)',
        '│       ├── /confirm (POST)',
        '│       ├── /correct (PUT)',
        '│       ├── /count (POST)',
        '│       ├── /cancel (POST)',
        '│       ├── /carrier (POST)',
        '│       ├── /send (POST)',
        '│       ├── /seen (POST)',
        '│       ├── /status (POST)',
        '│       ├── /short (POST)',
        '│       ├── /reopen (POST)',
        '│       ├── /received-back (POST)',
        '│       ├── /return (POST)',
        '│       ├── /urgent (POST)',
        '│       ├── /outside (POST)',
        '│       │   └── -done (POST)',
        '│       ├── /delivered (POST)',
        '│       ├── /fields (POST)',
        '│       ├── /payments (POST)',
        '│       │   └── /:paymentId/cancel (POST)',
        '│       ├── /photo-address (POST)',
        '│       ├── /photo-sent (POST)',
        '│       ├── /photos (GET, HEAD)',
        '│       ├── /memos (POST)',
        '│       │   └── /:memoId (DELETE)',
        '│       └── /history (GET, HEAD)',
        '├── /api/sign-up (POST)',
        '├── /api/staff-setup (GET, HEAD, PUT)',
        '├── /api/delivery-fields (GET, HEAD, PUT)',
        '├── /api/delivery-setup (GET, HEAD, PUT)',
        '├── /api/deliveries/:id/fields (POST)',
        '├── /api/deliveries/:id/fail (POST)',
        '├── /api/deliveries/:id/deliver (POST)',
        '├── /api/deliveries/:id/day (POST)',
        '├── /api/deliveries/:id/driver (POST)',
        '│   └── -note (POST)',
        '├── /api/deliveries/:id/point (POST)',
        '├── /api/deliveries/:id/photo (GET, HEAD)',
        '│   ├── -address (POST)',
        '│   └── -sent (POST)',
        '├── /api/deliveries/:id/seen (POST)',
        '├── /api/deliveries/:id/status (POST)',
        '├── /api/deliveries/:id/cancel (POST)',
        '├── /api/deliveries/:id/message-photos (GET, HEAD)',
        '├── /api/flow-setup (GET, HEAD, PUT)',
        '│   └── /presses (GET, HEAD, PUT)',
        '├── /api/first-setup (POST)',
        '│   └── /quiet (POST)',
        '├── /api/employees (POST)',
        '│   ├── /import (POST)',
        '│   ├── /names (PUT)',
        '│   └── /:id (PUT)',
        '│       ├── /archive (POST)',
        '│       ├── /restore (POST)',
        '│       ├── /password (PUT)',
        '│       ├── /passkeys (GET, HEAD, DELETE)',
        '│       ├── /photo (GET, HEAD, PUT, DELETE)',
        '│       ├── /delete (POST)',
        '│       ├── /email (PUT)',
        '│       ├── /qr (POST)',
        '│       ├── /invite (POST)',
        '│       └── /history (GET, HEAD)',
        '│           └── /by (GET, HEAD)',
        '├── /api/track (GET, HEAD)',
        '├── /api/reconciliations/:day/:driverId/close (POST)',
        '├── /api/request (POST)',
        '├── /api/rounds/:day/order (POST)',
        '└── /api/rounds/:day/driver (POST)',
      ].join('\n')}\n`,
    );
  });
});

describe('The tunnel reaches every route, and so reaches no more than the operator’s handle does plain', () => {
  const tenantRoutes = [
    ['GET', '/api/config'],
    ['PUT', '/api/config'],
    ['GET', '/api/staff-setup'],
    ['POST', '/api/employees'],
    ['GET', '/api/copies/staff'],
    ['GET', '/api/auth/me'],
    ['GET', '/api/copies/orders/2026-10-01'],
  ] as const;

  it('refuses an operator’s handle at every tenant route through the tunnel exactly as it does plain', async () => {
    const t = await signedInOperator();
    expect((await t.make(acme)).statusCode).toBe(201);
    const headers = { 'x-client-code': acme.code, [DEVICE_HEADER]: DEVICE, 'x-auth-id': t.authId };
    for (const [method, path] of tenantRoutes) {
      const body = method === 'GET' ? undefined : {};
      const plain = await t.app.inject({
        method,
        url: path,
        headers,
        ...(body ? { payload: body } : {}),
      });
      // The company's settings read is public (its name and colour); every other call asks a person.
      const open = method === 'GET' && path === '/api/config';
      expect(plain.statusCode, `${method} ${path}`).toBe(open ? 200 : 401);
      {
        const sealed = await scrambleJson(
          { method, path, headers, ...(body ? { body } : {}) },
          randomBytes(16),
        );
        const reply = await t.app.inject({
          method: 'POST',
          url: '/api/request',
          headers: { 'content-type': TUNNEL_TYPE },
          payload: Buffer.from(sealed),
        });
        const answer = await openAnswer(reply.rawPayload);
        expect([method, path, answer?.status]).toEqual([method, path, plain.statusCode]);
        expect(JSON.parse(answer!.text)).toEqual(plain.json());
      }
    }
  });

  it('opens no tenant route to the operator through a tunnelled call to the operator’s own, nor a tunnel inside a tunnel', async () => {
    const t = await signedInOperator();
    const headers = withAuth(t.authId);
    const through = async (call: object) => {
      const reply = await t.app.inject({
        method: 'POST',
        url: '/api/request',
        headers: { 'content-type': TUNNEL_TYPE },
        payload: Buffer.from(await scrambleJson(call, randomBytes(16))),
      });
      return reply;
    };
    const own = await through({ method: 'GET', path: '/api/operator/clients', headers });
    expect((await openAnswer(own.rawPayload))?.status).toBe(200);
    expect((await through({ method: 'POST', path: '/api/request', headers })).statusCode).toBe(400);
  });
});

describe('The operator is shown every client on the stack, newest first, from the index alone', () => {
  const list = (t: Awaited<ReturnType<typeof signedInOperator>>) =>
    t.app.inject({ method: 'GET', url: '/api/operator/clients', headers: withAuth(t.authId) });

  it('lists each client’s code, name as made, made-on time and link path, newest first, those with no time after them by code', async () => {
    const t = await signedInOperator();
    await seedTenant(t.client, 'zeta-co');
    await seedTenant(t.client, 'alpha-co');
    await createClient(t.client, {
      code: 'older',
      name: 'Older',
      madeAt: Date.UTC(2026, 8, 1, 12),
    });
    expect((await t.make(acme)).statusCode).toBe(201);
    t.time.advance(DAY_MS);
    await t.signInAgain();
    expect(
      (await t.make({ code: 'newer', name: 'Newer', ownerName: 'Nguyễn Thị Hoa' })).statusCode,
    ).toBe(201);

    const answer = await list(t);
    expect(answer.statusCode).toBe(200);
    const { clients } = clientListReplySchema.parse(answer.json());
    expect(clients.map((client) => client.code)).toEqual([
      'newer',
      'acme',
      'older',
      'alpha-co',
      'zeta-co',
    ]);
    expect(clients[0]).toEqual({
      code: 'newer',
      name: 'Newer',
      madeAt: Date.UTC(2026, 9, 29, 9),
      link: '/login?client-code=newer',
      box: 'home',
    });
    expect(clients.map((client) => client.madeAt)).toEqual([
      Date.UTC(2026, 9, 29, 9),
      Date.UTC(2026, 9, 28, 9),
      Date.UTC(2026, 8, 1, 12),
      null,
      null,
    ]);
  });

  it('The link’s path is the one the create answered, built by one function', async () => {
    const t = await signedInOperator();
    const made = createClientReplySchema.parse((await t.make(acme)).json());

    const { clients } = clientListReplySchema.parse((await list(t)).json());
    expect(clients.map((client) => client.link)).toEqual([made.link]);
  });

  it('Create writes the time of the BFF’s own clock into the index, and a time sent by the caller is refused', async () => {
    const t = await signedInOperator();
    expect((await t.make({ ...acme, madeAt: 5 })).statusCode).toBe(400);
    expect(await t.client.getRecord(recordKeys.client(acme.code))).toBeNull();

    expect((await t.make(acme)).statusCode).toBe(201);
    const index = storedClientSchema.parse((await t.client.getRecord('client.acme'))?.data);
    expect(index.madeAt).toBe(Date.UTC(2026, 9, 28, 9));
  });

  it('shows the name given when the client was made, though its root has renamed the company since', async () => {
    const t = await signedInOperator();
    const made = createClientReplySchema.parse((await t.make(acme)).json());
    const app = scoped(t.app, 'acme');
    const root = await signIn(app, { name: made.rootName, password: made.password });
    const doc = configDocSchema.parse(
      (
        await app.inject({
          method: 'GET',
          url: '/api/config',
          headers: withAuth(root.body.authId),
        })
      ).json(),
    );
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/config',
      headers: withAuth(root.body.authId),
      payload: { config: { ...doc.config, name: 'Renamed Trading' }, version: doc.version },
    });
    expect(saved.statusCode).toBe(200);

    const { clients } = clientListReplySchema.parse((await list(t)).json());
    expect(clients.map((client) => client.name)).toEqual(['Acme Trading']);
  });

  it('A code already taken leaves the client that holds it as it was, in the list too', async () => {
    const t = await signedInOperator();
    await t.make(acme);
    t.time.advance(DAY_MS);
    await t.signInAgain();
    expect(
      (await t.make({ code: 'acme', name: 'Other Name', ownerName: 'Nguyễn Thị Hoa' })).statusCode,
    ).toBe(409);

    const { clients } = clientListReplySchema.parse((await list(t)).json());
    expect(clients).toEqual([
      {
        code: 'acme',
        name: 'Acme Trading',
        madeAt: Date.UTC(2026, 9, 28, 9),
        link: '/login?client-code=acme',
        box: 'home',
      },
    ]);
  });

  it('reads no record of a client’s own: a list over one reads the prefix once and nothing else', async () => {
    let calls: ReturnType<typeof watched>['calls'] = [];
    const t = await signedInOperator({
      wrap: (client) => {
        const w = watched(client);
        calls = w.calls;
        return {
          ...w.wrapped,
          listRecords: (prefix) => {
            calls.push({ op: 'get', key: `list:${prefix}` });
            return client.listRecords(prefix);
          },
        };
      },
    });
    await t.make(acme);
    calls.length = 0;
    await list(t);

    const own = calls.filter((call) => !call.key.startsWith('operator.'));
    expect(own).toEqual([{ op: 'get', key: 'list:client.' }]);
  });

  it('answers 500, naming no key, when c-storage holds more than it returned, a record does not parse or a key holds no code', async () => {
    const broken = {
      more: { records: [], more: true },
      record: {
        records: [{ key: 'client.secret-co', data: { id: 'not an id' }, tag: 'x' }],
        more: false,
      },
      key: {
        records: [
          {
            key: 'client.NOT A CODE',
            data: { id: newId(), name: 'X' },
            tag: 'x',
          },
        ],
        more: false,
      },
    };
    for (const [kind, reply] of Object.entries(broken)) {
      const t = await signedInOperator({
        wrap: (client) => ({ ...client, listRecords: () => Promise.resolve(reply) }),
      });
      const answer = await list(t);
      expect(answer.statusCode, kind).toBe(500);
      expect(answer.body, kind).not.toContain('secret-co');
      expect(answer.body, kind).not.toContain('NOT A CODE');
    }
  });

  it('logs each of those 500s by its kind, holding neither the key nor a value', async () => {
    const broken = {
      'the client index list is longer than c-storage returns': { records: [], more: true },
      'a client index record does not parse': {
        records: [
          { key: 'client.secret-co', data: { id: 'not an id', name: 'Secret Name' }, tag: 'x' },
        ],
        more: false,
      },
      'a client index key holds no client code': {
        records: [
          {
            key: 'client.NOT A CODE',
            data: { id: newId(), name: 'X' },
            tag: 'x',
          },
        ],
        more: false,
      },
    };
    for (const [kind, reply] of Object.entries(broken)) {
      const lines: string[] = [];
      const t = await signedInOperator({
        wrap: (client) => ({ ...client, listRecords: () => Promise.resolve(reply) }),
        logger: { stream: { write: (line: string) => void lines.push(line) } },
      });
      const answer = await list(t);
      const log = lines.join('\n');

      expect(answer.statusCode, kind).toBe(500);
      expect(log, kind).toContain(kind);
      for (const held of ['secret-co', 'Secret Name', 'NOT A CODE']) {
        expect(log, `${kind}: ${held}`).not.toContain(held);
      }
    }
  });

  it('answers 503 when c-storage does not answer, never a signed-out 401', async () => {
    const t = await signedInOperator({
      wrap: (client) => ({
        ...client,
        listRecords: () => Promise.reject(new CStorageError(null, 'c-storage did not answer')),
      }),
    });

    expect((await list(t)).statusCode).toBe(503);
  });
});

describe('No BFF answer carries c-storage’s /health body', () => {
  it('answers a path that is c-storage’s health, or names it, with the BFF’s own 404', async () => {
    const t = await signedInOperator();
    await seedTenant(t.client, 'acme');
    const app = scoped(t.app, 'acme');
    const answers = await Promise.all([
      app.inject({ method: 'GET', url: '/health' }),
      app.inject({ method: 'GET', url: '/api/health' }),
      app.inject({ method: 'GET', url: '/api/operator/health', headers: withAuth(t.authId) }),
      app.inject({ method: 'GET', url: '/api/config' }),
    ]);
    expect(answers.map((answer) => answer.statusCode)).toEqual([404, 404, 404, 404]);
    for (const answer of answers) {
      expect(answer.body).not.toContain('buildVersion');
      expect(answer.body).not.toContain('"OK"');
    }
  });
});

describe('The local stack makes its demo client by the same function, with settings of its own', () => {
  it('starts the client on the settings it is given over the starting ones', async () => {
    const t = await bffOn(cs);
    const made = await createClient(t.client, {
      code: 'demo',
      name: 'Minh Phát',
      madeAt: Date.UTC(2026, 8, 14, 12),
      settings: { colour: '#2f7d6d', languages: ['vi'] },
    });
    if (made === 'taken') throw new Error('the code was free');
    const doc = configDocSchema.parse(
      (await scoped(t.app, 'demo').inject({ method: 'GET', url: '/api/config' })).json(),
    );
    expect(doc.config).toMatchObject({ name: 'Minh Phát', colour: '#2f7d6d', languages: ['vi'] });
  });
});
