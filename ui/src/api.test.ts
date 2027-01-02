import {
  addDays,
  CALL_WAIT_MS,
  CLOSED_DAY_KIND,
  CUSTOMER_KIND,
  customerIdOf,
  DEFAULT_LINE,
  newestOf,
  PRODUCT_KIND,
  ORDER_KIND,
  REQUEST_KIND,
  HELD_COPIES_MAX,
  LIST_FULL,
  PAGE_BEHIND,
  pageForms,
  RECORD_DELETED,
  GONE_CUSTOMER,
  goneProduct,
  NO_PICTURES,
  photoAddressRequestOf,
  type TenantConfig,
  filedKindOf,
  newFiledId,
  countedPresses,
  stamped,
  TRACKING_OFF,
} from '@credo/shared';
import { newId } from './ids';
import {
  DEMO_DELIVERIES as DELIVERIES,
  DEMO_ORDERS as ORDERS,
  DEMO_PRESSES,
  DEMO_RECONCILIATIONS,
  DEMO_WALK_PROOF,
  demoId,
  DEMO_MADE_TAG,
} from '@credo/shared/demo';
import { describe, expect, it, vi } from 'vitest';
import { type Api, ApiError, createApi, hopOf } from './api';
import { DEMO_OWN_LINE } from '@credo/shared/demo';

/** The data set's records with the customer's copy saying its form, as one written now does: what an answer is read
 * back as. */
const written = <T extends { customer: object }>(records: readonly T[]): T[] =>
  records.map((record) => ({ ...record, customer: stamped(CUSTOMER_KIND, record.customer) }));
const DEMO_DELIVERIES = written(DELIVERIES);
const DEMO_ORDERS = written(ORDERS);

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};
const doc = { config, version: 'v1' };

type Call = { path: string; init: RequestInit };

/** A fetch that answers each call in turn and records what was sent. */
function fake(...answers: (Response | Error)[]) {
  return fakeAt(undefined, ...answers);
}

/** The same with a clock of the test's own, for the calls that time themselves. */
function fakeAt(now: (() => number) | undefined, ...answers: (Response | Error)[]) {
  const calls: Call[] = [];
  const call: typeof fetch = (path, init) => {
    calls.push({ path: path instanceof Request ? path.url : path.toString(), init: init ?? {} });
    const answer = answers.shift() ?? new Response('{}', { status: 500 });
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  };
  const api = createApi({
    deviceId: () => 'device-0001',
    clientCode: () => 'minh-phat',
    authId: () => 'device-0001.secret',
    operatorAuthId: () => 'device-0001.operator',
    fetch: call,
    ...(now ? { now } : {}),
  });
  return { calls, api };
}

const credential = {
  id: 'k',
  rawId: 'k',
  type: 'public-key' as const,
  response: { clientDataJSON: 'x' },
  clientExtensionResults: {},
};
const options = { challenge: 'Zm9v' };
const confirm = { token: 'c.s', response: credential };
const session = { authId: 'a.b', expiresAt: 1, operator: { id: 'o1', name: 'operator' } };
const link = 'l'.repeat(43);

/** A version as the back end makes them. */
const tag = demoId(90);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const headersOf = (call: Call | undefined) => new Headers(call?.init.headers);

describe('the API client', () => {
  it('A write carries its body as sent and no hash of it: the edge asks for none', async () => {
    const { calls, api } = fake(
      json({ authId: 'a.b', expiresAt: 1, user: { name: 'root', root: true } }),
      new Response(null, { status: 204 }),
      json(doc),
    );

    await api.signIn('root', 'pw');
    await api.signOut();
    await api.saveConfig(config, 'v1');

    expect(calls[0]?.init.body).toBe('{"name":"root","password":"pw"}');
    expect(calls[1]?.init.body).toBeNull();
    for (const call of calls) expect(headersOf(call).has('x-amz-content-sha256')).toBe(false);
  });

  it('Every call of a client’s carries its code, and a code is sent exactly as the device keeps it', async () => {
    const { calls, api } = fake(
      json(doc),
      json({ authId: 'a.b', expiresAt: 1, user: { name: 'root', root: true } }),
      new Response(null, { status: 204 }),
      json({ user: { name: 'root', root: true } }),
      json(doc),
    );

    await api.getConfig();
    await api.signIn('root', 'pw');
    await api.signOut();
    await api.me();
    await api.saveConfig(config, 'v1');

    expect(calls.map((call) => headersOf(call).get('x-client-code'))).toEqual(
      Array(5).fill('minh-phat'),
    );
  });

  it('sends the page’s forms on a company’s calls and never on the operator’s', async () => {
    const { api, calls } = fake(json(doc), json({ clients: [] }));
    await api.getConfig();
    await api.listClients().catch(() => undefined);

    expect(headersOf(calls[0]).get('x-page-forms')).toBe(pageForms());
    expect(headersOf(calls[1]).has('x-page-forms')).toBe(false);
  });

  it('reads a 412 marked page-behind as an error of its own on any call, and another 412 as any refusal', async () => {
    const behind = json({ error: 'Page behind', details: PAGE_BEHIND }, 412);
    const { api } = fake(behind, json({ error: 'Precondition' }, 412));

    await expect(api.getConfig()).rejects.toMatchObject({ status: 412, detail: PAGE_BEHIND });
    await expect(api.getConfig()).rejects.toMatchObject({ detail: null });
  });

  it('sends no client code before the device has one', async () => {
    const call: typeof fetch = (_path, init) => {
      expect(new Headers(init?.headers).has('x-client-code')).toBe(false);
      return Promise.resolve(json(doc));
    };
    await createApi({
      deviceId: () => 'device-0001',
      clientCode: () => null,
      authId: () => null,
      operatorAuthId: () => null,
      fetch: call,
    }).getConfig();
  });

  it('The operator’s calls carry the operator’s handle and no client code, and a client’s carry its own handle', async () => {
    const { calls, api } = fake(
      json({ authId: 'a.b', expiresAt: 1, operator: { id: 'o1', name: 'operator' } }),
      json({ operator: { id: 'o1', name: 'operator' } }),
      json({ link: '/login?client-code=minh-phat', rootName: 'root', password: 'x' }, 201),
      new Response(null, { status: 204 }),
      json({ user: { name: 'root', root: true } }),
    );

    await api.operatorPasskeySignIn({ token: 't.s', response: credential });
    await api.operatorMe();
    await api.makeClient('minh-phat', 'Minh Phát', 'Nguyễn Thị Hoa');
    await api.operatorSignOut();
    await api.me();

    expect(calls.map((call) => call.path)).toEqual([
      '/api/operator/passkey/sign-in',
      '/api/operator/me',
      '/api/operator/clients',
      '/api/operator/sign-out',
      '/api/auth/me',
    ]);
    for (const call of calls.slice(0, 4)) {
      expect(headersOf(call).has('x-client-code')).toBe(false);
    }
    expect(headersOf(calls[1]).get('x-auth-id')).toBe('device-0001.operator');
    expect(headersOf(calls[4]).get('x-auth-id')).toBe('device-0001.secret');
    expect(calls[2]?.init.body).toBe(
      '{"code":"minh-phat","name":"Minh Phát","ownerName":"Nguyễn Thị Hoa"}',
    );
  });

  it('A client made is returned whole, a code taken is a result and any other refusal an error', async () => {
    const made = { link: '/login?client-code=minh-phat', rootName: 'root', password: 'x' };
    const { api } = fake(
      json(made, 201),
      json({ error: 'That code is taken' }, 409),
      json({}, 400),
      json({ link: 1 }, 201),
      json({}, 401),
      json({}, 503),
      json({}, 401),
    );

    expect(await api.makeClient('minh-phat', 'A', 'Nguyễn Thị Hoa')).toEqual({
      kind: 'made',
      client: made,
    });
    expect(await api.makeClient('minh-phat', 'A', 'Nguyễn Thị Hoa')).toEqual({ kind: 'taken' });
    await expect(api.makeClient('x', 'A', 'Nguyễn Thị Hoa')).rejects.toMatchObject({ status: 400 });
    await expect(api.makeClient('minh-phat', 'A', 'Nguyễn Thị Hoa')).rejects.toMatchObject({
      status: null,
    });
    await expect(api.operatorMe()).rejects.toMatchObject({ status: 401 });
    await expect(api.operatorSignOut()).rejects.toMatchObject({ status: 503 });
    await expect(
      api.operatorPasskeySignIn({ token: 't.s', response: credential }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('A client is made with its owner’s phone, and a phone is looked up, the number in the body alone', async () => {
    const made = { link: '/login?client-code=minh-phat', rootName: 'root', password: 'x' };
    const found = { companies: [{ code: 'hoa-sen', name: 'Hoa Sen' }], whole: false };
    const { calls, api } = fake(json(made, 201), json(found), json({}, 401));

    await api.makeClient('minh-phat', 'A', 'B', undefined, undefined, '0901234567');
    expect(await api.companiesOfPhone('0901234567')).toEqual(found);
    await expect(api.companiesOfPhone('0901234567')).rejects.toMatchObject({ status: 401 });

    expect(calls[0]?.init.body).toBe(
      '{"code":"minh-phat","name":"A","ownerName":"B","ownerPhone":"0901234567"}',
    );
    expect([calls[1]?.init.method, calls[1]?.path]).toEqual(['POST', '/api/operator/owner-phone']);
    expect(calls[1]?.init.body).toBe('{"phone":"0901234567"}');
    expect(headersOf(calls[1]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('A client is deleted by DELETE on its own path, the touch in the body; how many records are left comes back, and a refusal or a wrong shape is an error', async () => {
    const { calls, api } = fake(
      json({ left: 3 }),
      json({ left: 0 }),
      json({}, 404),
      json({ left: 'none' }),
    );

    expect(await api.deleteClient('binh-an', { confirm })).toEqual({ left: 3 });
    expect(await api.deleteClient('binh-an', { confirm })).toEqual({ left: 0 });
    await expect(api.deleteClient('binh-an', { confirm })).rejects.toMatchObject({ status: 404 });
    await expect(api.deleteClient('binh-an', { confirm })).rejects.toMatchObject({ status: null });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an');
    expect(calls[0]?.init.method).toBe('DELETE');
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ confirm });
  });

  it('A deletion is continued with no request at all: the call carries no body', async () => {
    const { calls, api } = fake(json({ left: 0 }));

    expect(await api.deleteClient('binh-an', null)).toEqual({ left: 0 });
    expect(calls[0]?.init.body ?? null).toBeNull();
  });

  it('A root’s password is set by POST with the operator’s handle and no client code, the touch in the body; the made one is returned, and a refusal or a wrong shape is an error', async () => {
    const { calls, api } = fake(
      json({ made: 'Abcdef1!' }),
      json({ made: null }),
      json({}, 403),
      json({ password: 'x' }),
    );

    expect(await api.setRootPassword('binh-an', { password: null, confirm })).toEqual({
      made: 'Abcdef1!',
    });
    expect(await api.setRootPassword('binh-an', { password: 'Abcdef1!', confirm })).toEqual({
      made: null,
    });
    await expect(api.setRootPassword('binh-an', { password: null, confirm })).rejects.toMatchObject(
      { status: 403 },
    );
    await expect(api.setRootPassword('binh-an', { password: null, confirm })).rejects.toMatchObject(
      { status: null },
    );
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/root-password');
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ password: 'Abcdef1!', confirm });
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('A client’s sign-in methods are read and saved with the operator’s handle and no client code; a 409 is a result holding the methods as now, and a refusal or a wrong shape is an error', async () => {
    const some = { code: true, email: false, qr: false, passkey: false };
    const tag = demoId(99);
    const { calls, api } = fake(
      json({ methods: some, version: DEMO_MADE_TAG }),
      json({ methods: { ...some, qr: true }, version: tag }),
      json({ error: 'Conflict', current: { methods: some, version: tag } }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 503),
      json({ methods: { code: 1 }, version: DEMO_MADE_TAG }),
      json({}, 404),
      json({}, 503),
    );

    expect(await api.getClientSignInMethods('binh-an')).toEqual({
      methods: some,
      version: DEMO_MADE_TAG,
    });
    expect(
      await api.setClientSignInMethods('binh-an', {
        methods: { ...some, qr: true },
        version: DEMO_MADE_TAG,
      }),
    ).toEqual({ kind: 'saved', doc: { methods: { ...some, qr: true }, version: tag } });
    expect(
      await api.setClientSignInMethods('binh-an', { methods: some, version: DEMO_MADE_TAG }),
    ).toEqual({
      kind: 'conflict',
      current: { methods: some, version: tag },
    });
    await expect(
      api.setClientSignInMethods('binh-an', { methods: some, version: DEMO_MADE_TAG }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      api.setClientSignInMethods('binh-an', { methods: some, version: tag }),
    ).rejects.toMatchObject({ status: 503 });
    await expect(api.getClientSignInMethods('binh-an')).rejects.toMatchObject({ status: null });
    await expect(api.getClientSignInMethods('nobody')).rejects.toMatchObject({ status: 404 });
    await expect(api.getClientSignInMethods('binh-an')).rejects.toMatchObject({ status: 503 });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/sign-in-methods');
    expect(calls[1]?.init.method).toBe('PUT');
    expect(JSON.parse(calls[1]?.init.body as string)).toEqual({
      methods: { ...some, qr: true },
      version: DEMO_MADE_TAG,
    });
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('A client’s groups shown are read and saved with the operator’s handle and no client code; a 409 is a result holding the groups as now, and a refusal or a wrong shape is an error', async () => {
    const some = {
      branding: true,
      languages: false,
      staff: true,
      customers: true,
      orders: true,
      deliveries: true,
      reconcile: true,
      products: true,
      prices: true,
      stock: true,
      flow: true,
    };
    const tag = demoId(99);
    const { calls, api } = fake(
      json({ shown: some, version: null }),
      json({ shown: { ...some, staff: false }, version: tag }),
      json({ error: 'Conflict', current: { shown: some, version: tag } }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 503),
      json({ shown: { branding: 1 }, version: null }),
      json({}, 404),
    );

    expect(await api.getSettingsShown('binh-an')).toEqual({ shown: some, version: null });
    expect(
      await api.setSettingsShown('binh-an', { shown: { ...some, staff: false }, version: null }),
    ).toEqual({ kind: 'saved', doc: { shown: { ...some, staff: false }, version: tag } });
    expect(await api.setSettingsShown('binh-an', { shown: some, version: null })).toEqual({
      kind: 'conflict',
      current: { shown: some, version: tag },
    });
    await expect(
      api.setSettingsShown('binh-an', { shown: some, version: null }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      api.setSettingsShown('binh-an', { shown: some, version: tag }),
    ).rejects.toMatchObject({ status: 503 });
    await expect(api.getSettingsShown('binh-an')).rejects.toMatchObject({ status: null });
    await expect(api.getSettingsShown('nobody')).rejects.toMatchObject({ status: 404 });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/settings-shown');
    expect(calls[1]?.init.method).toBe('PUT');
    expect(JSON.parse(calls[1]?.init.body as string)).toEqual({
      shown: { ...some, staff: false },
      version: null,
    });
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('who presses each step is read and saved on the company’s own route, a 409 a result holding the lists as now, and a refusal an error', async () => {
    const tag = demoId(98);
    const none = { presses: {}, version: null };
    const saved = { presses: DEMO_PRESSES, version: tag };
    const { calls, api } = fake(
      json(none),
      json(saved),
      json({ error: 'Conflict', current: none }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 400),
      json({}, 403),
    );
    const request = { presses: DEMO_PRESSES, version: null };

    expect(await api.getPresses()).toEqual(none);
    expect(await api.savePresses(request)).toEqual({ kind: 'saved', doc: saved });
    expect(await api.savePresses(request)).toEqual({ kind: 'conflict', current: none });
    await expect(api.savePresses(request)).rejects.toMatchObject({ status: 409 });
    await expect(api.savePresses(request)).rejects.toMatchObject({ status: 400 });
    await expect(api.getPresses()).rejects.toMatchObject({ status: 403 });
    expect(calls.map((call) => [call.init.method, call.path]).slice(0, 2)).toEqual([
      ['GET', '/api/flow-setup/presses'],
      ['PUT', '/api/flow-setup/presses'],
    ]);
  });

  it('flow-editor#9: the root’s statuses and rules are read and saved on the company’s own route, a 409 a result holding the config as now, and a refusal an error', async () => {
    const tag = demoId(98);
    const { calls, api } = fake(
      json({ line: DEFAULT_LINE, version: null }),
      json({ line: DEMO_OWN_LINE, version: tag }),
      json({ error: 'Conflict', current: { line: DEFAULT_LINE, version: null } }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 400),
      json({}, 403),
    );

    expect(await api.getFlowSetup()).toEqual({ line: DEFAULT_LINE, version: null });
    expect(await api.saveFlowSetup({ line: DEMO_OWN_LINE, version: null })).toEqual({
      kind: 'saved',
      doc: { line: DEMO_OWN_LINE, version: tag },
    });
    expect(await api.saveFlowSetup({ line: DEMO_OWN_LINE, version: null })).toEqual({
      kind: 'conflict',
      current: { line: DEFAULT_LINE, version: null },
    });
    await expect(api.saveFlowSetup({ line: DEMO_OWN_LINE, version: null })).rejects.toMatchObject({
      status: 409,
    });
    await expect(api.saveFlowSetup({ line: DEMO_OWN_LINE, version: tag })).rejects.toMatchObject({
      status: 400,
    });
    await expect(api.getFlowSetup()).rejects.toMatchObject({ status: 403 });
    expect(calls.map((call) => [call.init.method, call.path])).toEqual([
      ['GET', '/api/flow-setup'],
      ['PUT', '/api/flow-setup'],
      ['PUT', '/api/flow-setup'],
      ['PUT', '/api/flow-setup'],
      ['PUT', '/api/flow-setup'],
      ['GET', '/api/flow-setup'],
    ]);
    expect(JSON.parse(calls[1]?.init.body as string)).toEqual({
      line: DEMO_OWN_LINE,
      version: null,
    });
  });

  it('Goods received are sent over the version read: a 409 that carries the figures is a result, one that carries none and a refusal are errors', async () => {
    const id = demoId(7);
    const version = demoId(8);
    const reply = { id, kept: true, version, hand: 12_000, held: 0, moves: [], holds: [] };
    const figures = { id, kept: true, version: demoId(9), hand: 7_000, held: 0 };
    const { calls, api } = fake(
      json(reply),
      json({ error: 'Conflict', current: figures }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 400),
    );

    expect(await api.receiveStock(id, { received: 2_000, version })).toEqual({
      kind: 'received',
      reply,
    });
    expect(await api.receiveStock(id, { received: 1_000, version })).toEqual({
      kind: 'moved',
      current: figures,
    });
    await expect(api.receiveStock(id, { received: 1_000, version })).rejects.toMatchObject({
      status: 409,
    });
    await expect(api.receiveStock(id, { received: 1_000, version })).rejects.toMatchObject({
      status: 400,
    });
    expect(calls.map((call) => [call.init.method, call.path])).toEqual(
      Array.from({ length: 4 }, () => ['POST', `/api/products/${id}/stock/received`]),
    );
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ received: 2_000, version });
  });

  it('A product’s stock is read from its own route and counted over the version read: a 409 that carries the figures is a result, one that carries none, a refusal and a wrong shape are errors', async () => {
    const id = demoId(7);
    const version = demoId(8);
    const reply = { id, kept: true, version, hand: 10_000, held: 0, moves: [], holds: [] };
    const figures = { id, kept: true, version: demoId(9), hand: 7_000, held: 0 };
    const { calls, api } = fake(
      json(reply),
      json({}, 404),
      json({ ...reply, hand: 12_000 }),
      json({ error: 'Conflict', current: figures }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 400),
      json({ id: 1 }),
    );

    expect(await api.getStock(id)).toEqual(reply);
    await expect(api.getStock(id)).rejects.toMatchObject({ status: 404 });
    expect(await api.countStock(id, { counted: 12_000, version })).toEqual({
      kind: 'counted',
      reply: { ...reply, hand: 12_000 },
    });
    expect(await api.countStock(id, { counted: 1_000, version })).toEqual({
      kind: 'moved',
      current: figures,
    });
    await expect(api.countStock(id, { counted: 1_000, version })).rejects.toMatchObject({
      status: 409,
    });
    await expect(api.countStock(id, { counted: 1_000, version })).rejects.toMatchObject({
      status: 400,
    });
    await expect(api.getStock(id)).rejects.toBeDefined();
    expect(calls.map((call) => [call.init.method, call.path])).toEqual([
      ['GET', `/api/products/${id}/stock`],
      ['GET', `/api/products/${id}/stock`],
      ['POST', `/api/products/${id}/count`],
      ['POST', `/api/products/${id}/count`],
      ['POST', `/api/products/${id}/count`],
      ['POST', `/api/products/${id}/count`],
      ['GET', `/api/products/${id}/stock`],
    ]);
    expect(JSON.parse(calls[2]?.init.body as string)).toEqual({ counted: 12_000, version });
  });

  it('A client’s lists of who presses are read and saved with the operator’s handle, a 409 a result and a refusal an error', async () => {
    const none = { presses: {}, version: null };
    const saved = { presses: countedPresses(DEMO_PRESSES), version: demoId(97) };
    const { calls, api } = fake(
      json(none),
      json(saved),
      json({ error: 'Conflict', current: none }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 400),
      json({}, 404),
    );
    const request = {
      presses: { 'order/draft': { departments: [demoId(1)] } },
      version: null,
    };

    expect(await api.getClientPresses('binh-an')).toEqual(none);
    expect(await api.setClientPresses('binh-an', request)).toEqual({ kind: 'saved', doc: saved });
    expect(await api.setClientPresses('binh-an', request)).toEqual({
      kind: 'conflict',
      current: none,
    });
    await expect(api.setClientPresses('binh-an', request)).rejects.toMatchObject({ status: 409 });
    await expect(api.setClientPresses('binh-an', request)).rejects.toMatchObject({ status: 400 });
    await expect(api.getClientPresses('nobody')).rejects.toMatchObject({ status: 404 });

    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/flow/presses');
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(calls[1]?.init.method).toBe('PUT');
  });

  it('a create carries a group’s file in its body', async () => {
    const made = { link: '/login?client-code=minh-phat', rootName: 'root', password: 'x' };
    const { calls, api } = fake(json(made, 201));

    await api.makeClient('minh-phat', 'A', 'B', undefined, '{}');

    expect(calls[0]?.init.body).toBe('{"code":"minh-phat","name":"A","ownerName":"B","file":"{}"}');
  });

  it('A client’s statuses and rules are read and saved with the operator’s handle and no client code; a 409 is a result holding the config as now, and a refusal or a wrong shape is an error', async () => {
    const tag = demoId(99);
    const { calls, api } = fake(
      json({ line: DEFAULT_LINE, version: null }),
      json({ line: DEMO_OWN_LINE, version: tag }),
      json({ error: 'Conflict', current: { line: DEFAULT_LINE, version: null } }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 400),
      json({ line: { steps: 1 }, version: null }),
      json({}, 404),
    );

    expect(await api.getFlow('binh-an')).toEqual({ line: DEFAULT_LINE, version: null });
    expect(await api.setFlow('binh-an', { line: DEMO_OWN_LINE, version: null })).toEqual({
      kind: 'saved',
      doc: { line: DEMO_OWN_LINE, version: tag },
    });
    expect(await api.setFlow('binh-an', { line: DEMO_OWN_LINE, version: null })).toEqual({
      kind: 'conflict',
      current: { line: DEFAULT_LINE, version: null },
    });
    await expect(
      api.setFlow('binh-an', { line: DEMO_OWN_LINE, version: null }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      api.setFlow('binh-an', { line: DEMO_OWN_LINE, version: tag }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(api.getFlow('binh-an')).rejects.toMatchObject({ status: null });
    await expect(api.getFlow('nobody')).rejects.toMatchObject({ status: 404 });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/flow');
    expect(calls[1]?.init.method).toBe('PUT');
    expect(JSON.parse(calls[1]?.init.body as string)).toEqual({
      line: DEMO_OWN_LINE,
      version: null,
    });
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('A client’s settings are read at the client’s route with the operator’s handle and no client code; a 404 or a failure throws its status', async () => {
    const { calls, api } = fake(json(doc), json({}, 404), json({}, 503), new Error('offline'));

    expect(await api.getClientSettings('binh-an')).toMatchObject(doc);
    await expect(api.getClientSettings('nobody')).rejects.toMatchObject({ status: 404 });
    await expect(api.getClientSettings('binh-an')).rejects.toMatchObject({ status: 503 });
    await expect(api.getClientSettings('binh-an')).rejects.toMatchObject({ status: null });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/settings');
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('A client’s picture is saved over the tag read at the client’s route, with the phone icon’s small size; a 409 holds the settings now, and a failure throws its status', async () => {
    const { calls, api } = fake(
      json(doc),
      json(doc),
      json({ error: 'Conflict', current: doc }, 409),
      json({ error: 'Conflict', current: null }, 409),
      json({}, 400),
    );

    expect(
      await api.setClientPicture('binh-an', 'logo', 'data:image/png;base64,AAAA', null),
    ).toMatchObject({ kind: 'saved', doc: { config, version: doc.version } });
    await api.setClientPicture(
      'binh-an',
      'app-icon',
      'data:image/png;base64,AAAA',
      'q1',
      'data:image/png;base64,BBBB',
    );
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/pictures/logo');
    expect(calls[0]?.init.method).toBe('PUT');
    expect(calls[0]?.init.body).toBe('{"picture":"data:image/png;base64,AAAA","version":null}');
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(calls[1]?.init.body).toBe(
      '{"picture":"data:image/png;base64,AAAA","version":"q1","small":"data:image/png;base64,BBBB"}',
    );
    expect(await api.setClientPicture('binh-an', 'logo', null, 'old')).toMatchObject({
      kind: 'conflict',
      doc: { config, version: doc.version },
    });
    expect(await api.setClientPicture('binh-an', 'logo', null, 'old')).toEqual({
      kind: 'conflict',
      doc: null,
    });
    await expect(api.setClientPicture('binh-an', 'logo', null, null)).rejects.toMatchObject({
      status: 400,
    });
  });

  it('A client’s picture is copied from another client by the picture’s own route with a body naming the source and the tag read; a 409 holds the settings now, and a failure throws its status', async () => {
    const { calls, api } = fake(
      json(doc),
      json({ error: 'Conflict', current: doc }, 409),
      json({}, 400),
    );
    const from = { code: 'hoa-sen', version: demoId(99) };

    expect(await api.copyClientPicture('binh-an', 'logo', from, null)).toMatchObject({
      kind: 'saved',
      doc: { config, version: doc.version },
    });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/pictures/logo');
    expect(calls[0]?.init.method).toBe('PUT');
    expect(calls[0]?.init.body).toBe(
      `{"from":{"code":"hoa-sen","version":"${from.version}"},"version":null}`,
    );
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(await api.copyClientPicture('binh-an', 'logo', from, 'old')).toMatchObject({
      kind: 'conflict',
      doc: { config, version: doc.version },
    });
    await expect(api.copyClientPicture('binh-an', 'logo', from, null)).rejects.toMatchObject({
      status: 400,
    });
  });

  it('A client’s settings are saved over the version read at the client’s route; a 409 is a result holding the settings now, and a 409 without them, a refusal or a wrong shape is an error', async () => {
    const next = { ...config, name: 'Hoa Sen Mới' };
    const { calls, api } = fake(
      json({ ...doc, config: next, version: 'v2' }),
      json({ error: 'Conflict', current: doc }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 400),
      new Error('offline'),
    );

    expect(await api.setClientSettings('binh-an', { config: next, version: 'v1' })).toMatchObject({
      kind: 'saved',
      doc: { config: next, version: 'v2' },
    });
    expect(await api.setClientSettings('binh-an', { config: next, version: 'v0' })).toMatchObject({
      kind: 'conflict',
      current: doc,
    });
    await expect(
      api.setClientSettings('binh-an', { config: next, version: 'v0' }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      api.setClientSettings('binh-an', { config: next, version: 'v0' }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      api.setClientSettings('binh-an', { config: next, version: 'v0' }),
    ).rejects.toMatchObject({ status: null });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/settings');
    expect(calls[0]?.init.method).toBe('PUT');
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ config: next, version: 'v1' });
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('A client’s staff switches are read and saved with the operator’s handle and no client code; a 409 is a result holding the switches as now, and a refusal or a wrong shape is an error', async () => {
    const off = {
      avatar: false,
      personalPhone: false,
      shortName: false,
      idCard: false,
      licence: false,
      birthDate: false,
      startDate: false,
      address: false,
    };
    const tag = demoId(99);
    const { calls, api } = fake(
      json({ switches: off, version: DEMO_MADE_TAG }),
      json({ switches: { ...off, avatar: true }, version: tag }),
      json({ error: 'Conflict', current: { switches: off, version: tag } }, 409),
      json({ error: 'Conflict' }, 409),
      json({}, 503),
      json({ switches: { avatar: 1 }, version: DEMO_MADE_TAG }),
      json({}, 404),
      json({}, 503),
    );

    expect(await api.getStaffSwitches('binh-an')).toEqual({
      switches: off,
      version: DEMO_MADE_TAG,
    });
    expect(
      await api.setStaffSwitches('binh-an', {
        switches: { ...off, avatar: true },
        version: DEMO_MADE_TAG,
      }),
    ).toEqual({
      kind: 'saved',
      doc: { switches: { ...off, avatar: true }, version: tag },
    });
    expect(
      await api.setStaffSwitches('binh-an', { switches: off, version: DEMO_MADE_TAG }),
    ).toEqual({
      kind: 'conflict',
      current: { switches: off, version: tag },
    });
    await expect(
      api.setStaffSwitches('binh-an', { switches: off, version: DEMO_MADE_TAG }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      api.setStaffSwitches('binh-an', { switches: off, version: tag }),
    ).rejects.toMatchObject({
      status: 503,
    });
    await expect(api.getStaffSwitches('binh-an')).rejects.toMatchObject({ status: null });
    await expect(api.getStaffSwitches('nobody')).rejects.toMatchObject({ status: 404 });
    await expect(api.getStaffSwitches('binh-an')).rejects.toMatchObject({ status: 503 });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/staff-switches');
    expect(calls[1]?.init.method).toBe('PUT');
    expect(JSON.parse(calls[1]?.init.body as string)).toEqual({
      switches: { ...off, avatar: true },
      version: DEMO_MADE_TAG,
    });
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('The operators are read with the operator’s handle and no client code, as answered; a refusal or a reply of the wrong shape is an error', async () => {
    const operators = [
      {
        id: demoId(201),
        name: 'operator',
        state: 'active',
        addedBy: null,
        addedByTerminal: true,
        addedAt: 5,
        passkeys: 2,
        signedInAt: null,
        you: true,
      },
    ];
    const { calls, api } = fake(
      json({ operators }),
      json({}, 401),
      json({ operators: [{ name: 1 }] }),
    );

    expect(await api.listOperators()).toEqual(operators);
    await expect(api.listOperators()).rejects.toMatchObject({ status: 401 });
    await expect(api.listOperators()).rejects.toMatchObject({ status: null });
    expect(calls[0]?.path).toBe('/api/operator/operators');
    expect(calls[0]?.init.method).toBe('GET');
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('An operator is added by POST of a name and the touch; the id and link come back, a 409 is a result, any other refusal or a wrong shape an error', async () => {
    const id = demoId(301);
    const { calls, api } = fake(
      json({ id, link: '/operator/join#abc' }, 201),
      json({ error: 'Conflict' }, 409),
      json({}, 403),
      json({ id: 'x' }, 201),
    );
    const request = { name: 'Thu Hà', confirm };

    expect(await api.addOperator(request)).toEqual({
      kind: 'made',
      id,
      link: '/operator/join#abc',
    });
    expect(await api.addOperator(request)).toEqual({ kind: 'taken' });
    await expect(api.addOperator(request)).rejects.toMatchObject({ status: 403 });
    await expect(api.addOperator(request)).rejects.toMatchObject({ status: null });
    expect(calls[0]?.path).toBe('/api/operator/operators');
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual(request);
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('A colleague’s new link is a POST of the touch to their link route and answers the path once; their delete is a DELETE of the touch to their route; any refusal, a 404 included, or a wrong shape an error', async () => {
    const id = demoId(203);
    const { calls, api } = fake(
      json({ link: '/operator/join#abc' }, 201),
      json({}, 403),
      json({ link: 1 }, 201),
      new Response(null, { status: 204 }),
      json({}, 404),
      json({}, 401),
    );

    expect(await api.newOperatorLink(id, { confirm })).toEqual({ link: '/operator/join#abc' });
    await expect(api.newOperatorLink(id, { confirm })).rejects.toMatchObject({ status: 403 });
    await expect(api.newOperatorLink(id, { confirm })).rejects.toMatchObject({ status: null });
    await api.deleteOperator(id, { confirm });
    await expect(api.deleteOperator(id, { confirm })).rejects.toMatchObject({ status: 404 });
    await expect(api.deleteOperator(id, { confirm })).rejects.toMatchObject({ status: 401 });
    expect(calls.slice(0, 1).map((call) => [call.init.method, call.path])).toEqual([
      ['POST', `/api/operator/operators/${id}/link`],
    ]);
    expect(calls[3]?.init.method).toBe('DELETE');
    expect(calls[3]?.path).toBe(`/api/operator/operators/${id}`);
    expect(JSON.parse(calls[3]?.init.body as string)).toEqual({ confirm });
    expect(headersOf(calls[3]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[3]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('The operator’s list is read with the operator’s handle and no client code, and returns the clients as answered; a refusal or a reply of the wrong shape is an error', async () => {
    const clients = [
      { code: 'binh-an', name: 'Bình An', madeAt: 5, link: '/login?client-code=binh-an' },
      { code: 'old-one', name: 'Old One', madeAt: null, link: '/login?client-code=old-one' },
    ];
    const { calls, api } = fake(json({ clients }), json({}, 401), json({ clients: [{ code: 1 }] }));

    expect(await api.listClients()).toEqual(clients);
    await expect(api.listClients()).rejects.toMatchObject({ status: 401 });
    await expect(api.listClients()).rejects.toMatchObject({ status: null });
    expect(calls[0]?.path).toBe('/api/operator/clients');
    expect(calls[0]?.init.method).toBe('GET');
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('sends the device id and the session handle on every call', async () => {
    const { calls, api } = fake(json({ user: { name: 'root', root: true } }));

    await api.me();

    expect(calls[0]?.path).toBe('/api/auth/me');
    expect(headersOf(calls[0]).get('x-device-id')).toBe('device-0001');
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.secret');
  });

  it('sends no handle before sign-in', async () => {
    const call: typeof fetch = (_path, init) => {
      expect(new Headers(init?.headers).get('x-auth-id')).toBeNull();
      return Promise.resolve(json(doc));
    };
    await createApi({
      deviceId: () => 'device-0001',
      clientCode: () => 'minh-phat',
      authId: () => null,
      operatorAuthId: () => null,
      fetch: call,
    }).getConfig();
  });

  it('A config that does not parse stops the boot', async () => {
    const { api } = fake(json({ config: { ...config, name: 7 }, version: 'v1' }));

    await expect(api.getConfig()).rejects.toMatchObject({ status: null });
  });

  it('reads a refusal by its status, and a call with no answer or no JSON as null', async () => {
    const { api } = fake(
      json({}, 404),
      json({}, 401),
      json({}, 503),
      new Response(null, { status: 500 }),
      new TypeError('fetch failed'),
      new Response('not json', { status: 200 }),
    );

    await expect(api.getConfig()).rejects.toMatchObject({ status: 404 });
    await expect(api.signIn('a', 'b')).rejects.toMatchObject({ status: 401 });
    await expect(api.me()).rejects.toMatchObject({ status: 503 });
    await expect(api.signOut()).rejects.toMatchObject({ status: 500 });
    await expect(api.me()).rejects.toBeInstanceOf(ApiError);
    await expect(api.signIn('a', 'b')).rejects.toMatchObject({ status: null });
  });

  it('A save over a newer one is a conflict, not an error', async () => {
    const { api } = fake(json({ error: 'Conflict', current: doc }, 409), json({}, 403));

    expect(await api.saveConfig(config, 'old')).toEqual({ kind: 'conflict' });
    await expect(api.saveConfig(config, 'old')).rejects.toMatchObject({ status: 403 });
  });

  it('returns the settings a save stored, with their new version', async () => {
    const { api } = fake(json({ config, version: 'v2' }));

    expect(await api.saveConfig(config, 'v1')).toEqual({
      kind: 'saved',
      doc: { config, version: 'v2', pictures: NO_PICTURES },
    });
  });

  it('a picture is saved by its kind with the tag it was read at, a moved tag is a conflict, any other refusal an error', async () => {
    const named = {
      config,
      version: 'v1',
      pictures: {
        logo: null,
        'logo-on-colour': { address: '/api/pictures/a/logo-on-colour?v=t', version: 't' },
        'tab-icon': null,
        'app-icon': null,
      },
    };
    const { calls, api } = fake(
      json(named),
      json({ error: 'Conflict', current: named }, 409),
      json({ error: 'Conflict', current: null }, 409),
      json({}, 400),
    );

    expect(await api.savePicture('logo-on-colour', 'data:image/png;base64,AAAA', null)).toEqual({
      kind: 'saved',
      doc: named,
    });
    expect(calls[0]?.path).toContain('/api/pictures/logo-on-colour');
    expect(calls[0]?.init.method).toBe('PUT');
    expect(calls[0]?.init.body).toBe('{"picture":"data:image/png;base64,AAAA","version":null}');
    expect(await api.savePicture('logo-on-colour', null, 'old')).toEqual({
      kind: 'conflict',
      doc: named,
    });
    // the phone-app icon's second size rides with it
    const { calls: more, api: second } = fake(json(named));
    await second.savePicture(
      'app-icon',
      'data:image/png;base64,AAAA',
      null,
      'data:image/png;base64,BBBB',
    );
    expect(more[0]?.init.body).toBe(
      '{"picture":"data:image/png;base64,AAAA","version":null,"small":"data:image/png;base64,BBBB"}',
    );
    expect(await api.savePicture('logo', null, 'old')).toEqual({ kind: 'conflict', doc: null });
    await expect(api.savePicture('logo', null, null)).rejects.toMatchObject({ status: 400 });
  });

  it('Sign-in and `me` answer the person’s resolved permissions; the UI’s parse defaults them to none', async () => {
    const { calls, api } = fake(
      json({ user: { name: 'lan', root: false } }),
      json({ user: { name: 'lan', root: false, permissions: { 'staff.canView': true } } }),
    );

    expect((await api.me()).user.permissions).toEqual({});
    expect((await api.me()).user.permissions).toEqual({ 'staff.canView': true });
    expect(calls.map(({ path }) => path)).toEqual(['/api/auth/me', '/api/auth/me']);
  });

  it('An answer naming a right this build does not know is read whole: the right is kept, and the page draws none of it', async () => {
    const { api } = fake(
      json({ user: { name: 'lan', root: false, permissions: { 'customers.canPurge': true } } }),
    );

    expect((await api.me()).user.permissions).toEqual({ 'customers.canPurge': true });
  });

  describe('the copies a device keeps, all read by one call', () => {
    const version = demoId(93);
    const next = demoId(94);
    const user = { name: 'lan', root: false, permissions: { 'customers.canView': true } };
    const customer = stamped(CUSTOMER_KIND, {
      id: demoId(1),
      code: 'KH-1',
      name: 'Lan',
      extra: {},
    });
    const product = {
      id: demoId(1),
      name: 'Lan',
      extra: {},
      code: 'SP-1',
      unit: 'bao',
      price: 1000,
      stocked: true,
    };
    const customers = { version: next, data: { records: [{ v: tag, record: customer }] } };
    const products = { version: next, data: { records: [{ v: tag, record: product }] } };
    const none = { version: '', data: { records: [] } };
    const answer = (moved: object, left: string[] = [], failed: string[] = []) =>
      json({ moved, left, failed, user });
    /** What each call sent. */
    const sent = (calls: Call[]) =>
      calls.map(({ init }) => JSON.parse(init.body as string) as { held: object });

    it('reads a newer answer whole: a field more in the reply, in a list and in a record, a right and a state it does not know', async () => {
      const later = stamped(CUSTOMER_KIND, {
        id: demoId(2),
        code: 'KH-2',
        name: 'x'.repeat(300),
        extra: {},
        nextField: 1,
      });
      const order = {
        ...DEMO_ORDERS[0],
        state: 'sent-on',
        customer: { ...DEMO_ORDERS[0].customer, nextField: 2 },
        nextField: 3,
      };
      const bigger = {
        moved: {
          customers: {
            version: next,
            data: { later: 1, records: [{ v: tag, beside: 2, record: later }] },
          },
          'orders/2026-12-13': {
            version: next,
            data: { records: [{ v: tag, record: order }] },
          },
        },
        left: [],
        failed: [],
        user: { ...user, permissions: { ...user.permissions, 'reports.canView': true }, more: 1 },
        build: 'abc',
      };
      const { api } = fake(json(bigger));

      const [customersRead, ordersRead] = await Promise.all([
        api.customersCopy(''),
        api.ordersCopy('2026-12-13', ''),
      ]);

      expect(customersRead).toEqual({
        changed: true,
        version: next,
        data: { later: 1, records: [{ v: tag, beside: 2, record: later }] },
      });
      expect(ordersRead).toMatchObject({
        changed: true,
        data: { records: [{ record: { state: 'sent-on', nextField: 3 } }] },
      });
    });

    it('reads a record from a save’s answer and from a 409’s as it came, whole', async () => {
      const newer = { ...DEMO_ORDERS[0], nextField: 1, schemaVersion: '29990101-0000-ffff' };
      const written = {
        day: newer.day,
        customerId: customerIdOf(newer.customer) ?? '',
        extra: {},
        version: tag,
      };
      const request = { ...written, lines: [{ productId: newer.lines[0].productId, quantity: 1 }] };
      const { api } = fake(
        json({ v: tag, record: newer, copy: { before: tag, after: tag }, request: null }),
        json({ current: { v: tag, record: newer } }, 409),
      );

      expect(await api.saveOrder(newer.id, request)).toMatchObject({
        kind: 'done',
        doc: { record: { nextField: 1, schemaVersion: '29990101-0000-ffff' } },
      });
      expect(await api.saveOrder(newer.id, request)).toMatchObject({
        kind: 'conflict',
        current: { record: { nextField: 1 } },
      });
    });

    it('gathers the reads a page opens on into one call, each with the version held, and gives each its own answer: whole, or "no change"', async () => {
      const staffVersion = `${version}.....dev`;
      const people = { setup: { departments: [], positions: [], extra: {} }, people: [] };
      const { calls, api } = fake(
        answer({
          staff: { version: staffVersion, data: people },
          customers,
          'orders/2026-12-13': none,
        }),
      );

      const read = await Promise.all([
        api.staffCopy(''),
        api.customersCopy(version),
        api.productsCopy(version),
        api.ordersCopy('2026-12-13', ''),
        api.deliveriesCopy('2026-12-13', version),
      ]);

      expect(read).toMatchObject([
        { changed: true, version: staffVersion, data: people },
        { changed: true, ...customers },
        { changed: false, version },
        { changed: true, ...none },
        { changed: false, version },
      ]);
      expect(calls.map(({ init, path }) => `${init.method} ${path}`)).toEqual(['POST /api/copies']);
      expect(sent(calls)).toEqual([
        {
          held: {
            staff: null,
            customers: version,
            products: version,
            'orders/2026-12-13': null,
            'deliveries/2026-12-13': version,
          },
        },
      ]);
    });

    it('reads the copy of the lists’ own fields in the same call as the lists, whole or as no change', async () => {
      const fields = { version: next, data: { customers: [], products: [] } };
      const { calls, api } = fake(answer({ 'list-fields': fields, customers }));

      const read = await Promise.all([api.listFieldsCopy(''), api.customersCopy(version)]);

      expect(read).toEqual([
        { changed: true, ...fields },
        { changed: true, ...customers },
      ]);
      expect(sent(calls)).toEqual([{ held: { 'list-fields': null, customers: version } }]);
    });

    it('reads the copy of the stock in the same call as the lists, whole or as no change', async () => {
      const stock = { version: next, data: { records: [] } };
      const rounds = { version: next, data: { records: [] } };
      const { calls, api } = fake(answer({ stock, rounds, customers }));

      const read = await Promise.all([
        api.stockCopy(''),
        api.roundsCopy(''),
        api.customersCopy(version),
      ]);

      expect(read).toEqual([
        { changed: true, ...stock },
        { changed: true, ...rounds },
        { changed: true, ...customers },
      ]);
      expect(sent(calls)).toEqual([{ held: { stock: null, rounds: null, customers: version } }]);
    });

    it('asks again at once for those an answer had no room for, and each is given as its answer comes', async () => {
      const { calls, api } = fake(answer({ customers }, ['products']), json({}, 503));

      const [first, second] = await Promise.allSettled([
        api.customersCopy(''),
        api.productsCopy(''),
      ]);

      expect(first).toEqual({ status: 'fulfilled', value: { changed: true, ...customers } });
      expect(second).toMatchObject({ status: 'rejected', reason: { status: 503 } });
      expect(sent(calls)).toEqual([
        { held: { customers: null, products: null } },
        { held: { products: null } },
      ]);
    });

    it('names no more than one call may, and the rest in the next', async () => {
      const days = Array.from({ length: HELD_COPIES_MAX + 3 }, (_, n) => addDays('2026-12-13', -n));
      const { calls, api } = fake(answer({}, ['orders/2026-12-13']), answer({}));

      await Promise.all(days.map((day) => api.ordersCopy(day, version)));

      const [first, second] = sent(calls).map(({ held }) => Object.keys(held));
      expect(first).toEqual(days.slice(0, HELD_COPIES_MAX).map((day) => `orders/${day}`));
      expect(second).toEqual([
        'orders/2026-12-13',
        ...days.slice(HELD_COPIES_MAX).map((day) => `orders/${day}`),
      ]);
    });

    it('asks whole for one asked for at two versions in a moment, which answers both; a read after the call has gone is a call of its own', async () => {
      const { calls, api } = fake(answer({ customers }), answer({}));

      const both = await Promise.all([api.customersCopy(version), api.customersCopy(next)]);
      expect(both).toEqual([
        { changed: true, ...customers },
        { changed: true, ...customers },
      ]);
      expect(await api.customersCopy(next)).toEqual({ changed: false, version: next });
      expect(sent(calls)).toEqual([{ held: { customers: null } }, { held: { customers: next } }]);
    });

    it('a refusal is each one’s error with the BFF’s status, and a copy that does not read is an error of its own alone', async () => {
      const { calls, api } = fake(
        json({}, 401),
        answer({ customers: { version: next, data: { records: [{}] } }, products }),
        json({ moved: {} }),
        answer({}, ['customers', 'products']),
      );

      const both = () =>
        Promise.allSettled([api.customersCopy(''), api.productsCopy('')]).then((all) =>
          all.map((one) => (one.status === 'fulfilled' ? 'read' : (one.reason as ApiError).status)),
        );
      expect(await both()).toEqual([401, 401]);
      expect(await both()).toEqual([null, 'read']);
      expect(await both()).toEqual([null, null]);
      // nor is an answer that leaves every one of them out, which is not asked for again
      expect(await both()).toEqual([null, null]);
      expect(calls).toHaveLength(4);
    });

    it('the app’s own ask hands on the back end’s build when the answer says it', async () => {
      const { api } = fake(json({ moved: {}, left: [], failed: [], user, build: 'abc123' }));

      expect(await api.checkCopies({ customers: '' })).toEqual({
        moved: {},
        user,
        build: 'abc123',
      });
    });

    it('the app’s own ask says that it is no use of the session, and is given all that moved with who the person is now', async () => {
      const { calls, api } = fake(
        answer({ customers }, ['products']),
        answer({ products }),
        json({}, 503),
      );
      const held = { staff: `${version}.....dev`, customers: '', products: version };

      expect(await api.checkCopies(held)).toEqual({ moved: { customers, products }, user });
      await expect(api.checkCopies(held)).rejects.toMatchObject({ status: 503 });
      expect(sent(calls)).toEqual([
        { held, renew: false },
        { held: { products: version }, renew: false },
        { held, renew: false },
      ]);
    });

    it('the app’s own ask keeps what its first call brought when the next fails, and names the copies no answer came for', async () => {
      const left = ['products', 'orders/2026-12-13'];
      const { api } = fake(answer({ customers }, left), json({}, 503));
      const held = {
        staff: `${version}.....dev`,
        customers: '',
        products: version,
        'orders/2026-12-13': null,
      };

      expect(await api.checkCopies(held)).toEqual({
        moved: { customers },
        user,
        missed: { names: left, error: new ApiError(503) },
      });
    });

    it('a copy the BFF could not read is a failed read of its own, beside the others read, and is not asked for again at once', async () => {
      const { calls, api } = fake(
        answer({ customers }, [], ['products']),
        answer({ customers }, [], ['products']),
      );

      const [first, second, third] = await Promise.allSettled([
        api.customersCopy(''),
        api.productsCopy(version),
        api.ordersCopy('2026-12-13', version),
      ]);
      expect(first).toEqual({ status: 'fulfilled', value: { changed: true, ...customers } });
      expect(second).toMatchObject({ status: 'rejected', reason: { status: null } });
      expect(third).toEqual({ status: 'fulfilled', value: { changed: false, version } });

      expect(await api.checkCopies({ customers: '', products: version })).toEqual({
        moved: { customers },
        user,
        missed: { names: ['products'], error: new ApiError(null) },
      });
      expect(calls).toHaveLength(2);
    });
  });

  describe('the staff calls', () => {
    const id = demoId(101);
    const person = { id, code: 'EMP-0001', name: 'Lan', department: null, position: null };
    const personDoc = {
      employee: person,
      version: 'e1',
      signIn: { name: 'EMP-0001', ready: true },
    };
    const copy = { before: demoId(91), after: demoId(92) };
    const savedDoc = { ...personDoc, copy };
    const conflict = {
      kind: 'conflict',
      current: {
        ...personDoc,
        employee: { ...person, permissions: {}, archived: false, extra: {} },
      },
    };
    const setupDoc = { setup: { departments: [], positions: [], extra: {} }, version: 's1' };

    it('reads and writes the staff setup, a save over a newer one being a conflict', async () => {
      const { calls, api } = fake(json(setupDoc), json(setupDoc), json({}, 409), json({}, 403));

      expect(await api.getStaffSetup()).toEqual(setupDoc);
      expect(await api.saveStaffSetup(setupDoc.setup, 's1')).toEqual({
        kind: 'saved',
        doc: setupDoc,
      });
      expect(await api.saveStaffSetup(setupDoc.setup, 's0')).toEqual({ kind: 'conflict' });
      await expect(api.saveStaffSetup(setupDoc.setup, 's1')).rejects.toMatchObject({ status: 403 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/staff-setup'],
        ['PUT', '/api/staff-setup'],
        ['PUT', '/api/staff-setup'],
        ['PUT', '/api/staff-setup'],
      ]);
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({
        setup: setupDoc.setup,
        version: 's1',
      });
    });

    it('reads and writes the customers’ own fields, a save over a newer one being a conflict', async () => {
      const own = { customFields: [] };
      const doc = { setup: own, version: 's1' };
      const { calls, api } = fake(
        json(doc),
        json(doc),
        json({}, 409),
        json({}, 403),
        json({}, 403),
      );

      expect(await api.getCustomerSetup()).toEqual(doc);
      expect(await api.saveCustomerSetup(own, 's1')).toEqual({ kind: 'saved', doc });
      expect(await api.saveCustomerSetup(own, 's0')).toEqual({ kind: 'conflict' });
      await expect(api.saveCustomerSetup(own, 's1')).rejects.toMatchObject({ status: 403 });
      await expect(api.getCustomerSetup()).rejects.toMatchObject({ status: 403 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/customer-setup'],
        ['PUT', '/api/customer-setup'],
        ['PUT', '/api/customer-setup'],
        ['PUT', '/api/customer-setup'],
        ['GET', '/api/customer-setup'],
      ]);
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ setup: own, version: 's1' });
    });

    it('reads and writes the code format of orders and of delivery requests by a route each, marks a prefix taken on the error, and a conflict is a result', async () => {
      const setup = { numbering: { prefix: 'SO-', digits: 4 } };
      const doc = { setup, version: 's1' };
      const { calls, api } = fake(
        json(doc),
        json(doc),
        json({}, 409),
        json({ error: 'Bad request', details: 'prefix-taken' }, 400),
        json({}, 403),
        json(doc),
      );

      expect(await api.getDocumentSetup('orders')).toEqual(doc);
      expect(await api.saveDocumentSetup('orders', setup, 's1')).toEqual({ kind: 'saved', doc });
      expect(await api.saveDocumentSetup('orders', setup, 's0')).toEqual({ kind: 'conflict' });
      await expect(api.saveDocumentSetup('deliveries', setup, 's1')).rejects.toMatchObject({
        status: 400,
        detail: 'prefix-taken',
      });
      await expect(api.getDocumentSetup('deliveries')).rejects.toMatchObject({ status: 403 });
      expect(await api.getDocumentSetup('deliveries')).toEqual(doc);
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/order-setup'],
        ['PUT', '/api/order-setup'],
        ['PUT', '/api/order-setup'],
        ['PUT', '/api/delivery-setup'],
        ['GET', '/api/delivery-setup'],
        ['GET', '/api/delivery-setup'],
      ]);
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ setup, version: 's1' });
    });

    it('reads and writes the products’ own fields by their own route, as the customers’ are', async () => {
      const own = { customFields: [] };
      const doc = { setup: own, version: 's1' };
      const { calls, api } = fake(
        json(doc),
        json(doc),
        json({}, 409),
        json({}, 403),
        json({}, 403),
        json(doc),
        json(doc),
        json({}, 409),
      );

      expect(await api.getProductSetup()).toEqual(doc);
      expect(await api.saveProductSetup(own, 's1')).toEqual({ kind: 'saved', doc });
      expect(await api.saveProductSetup(own, 's0')).toEqual({ kind: 'conflict' });
      await expect(api.saveProductSetup(own, 's1')).rejects.toMatchObject({ status: 403 });
      await expect(api.getProductSetup()).rejects.toMatchObject({ status: 403 });
      expect(await api.getClientProductSetup('binh-an')).toEqual(doc);
      expect(await api.setClientProductSetup('binh-an', own, 's1')).toEqual({
        kind: 'saved',
        doc,
      });
      expect(await api.setClientProductSetup('binh-an', own, 's0')).toEqual({ kind: 'conflict' });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/product-setup'],
        ['PUT', '/api/product-setup'],
        ['PUT', '/api/product-setup'],
        ['PUT', '/api/product-setup'],
        ['GET', '/api/product-setup'],
        ['GET', '/api/operator/clients/binh-an/product-setup'],
        ['PUT', '/api/operator/clients/binh-an/product-setup'],
        ['PUT', '/api/operator/clients/binh-an/product-setup'],
      ]);
    });

    it('reads and writes the orders’ own fields by their routes, the company’s and the operator’s', async () => {
      const own = { customFields: [] };
      const doc = { setup: own, version: 's1' };
      const { calls, api } = fake(
        json(doc),
        json(doc),
        json({}, 409),
        json({}, 403),
        json({}, 403),
        json(doc),
        json(doc),
        json({}, 409),
        json({}, 403),
        json({}, 403),
      );

      expect(await api.getDocumentFields('orders')).toEqual(doc);
      expect(await api.saveDocumentFields('orders', own, 's1')).toEqual({ kind: 'saved', doc });
      expect(await api.saveDocumentFields('orders', own, 's0')).toEqual({ kind: 'conflict' });
      await expect(api.saveDocumentFields('orders', own, 's1')).rejects.toMatchObject({
        status: 403,
      });
      await expect(api.getDocumentFields('orders')).rejects.toMatchObject({ status: 403 });
      expect(await api.getClientDocumentFields('binh-an', 'orders')).toEqual(doc);
      expect(await api.setClientDocumentFields('binh-an', 'orders', own, 's1')).toEqual({
        kind: 'saved',
        doc,
      });
      expect(await api.setClientDocumentFields('binh-an', 'orders', own, 's0')).toEqual({
        kind: 'conflict',
      });
      await expect(
        api.setClientDocumentFields('binh-an', 'orders', own, 's1'),
      ).rejects.toMatchObject({ status: 403 });
      await expect(api.getClientDocumentFields('binh-an', 'orders')).rejects.toMatchObject({
        status: 403,
      });
      expect(calls.slice(0, 2).map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/order-fields'],
        ['PUT', '/api/order-fields'],
      ]);
      expect([calls[5]?.init.method, calls[5]?.path]).toEqual([
        'GET',
        '/api/operator/clients/binh-an/order-fields',
      ]);
    });

    it('reads and writes the delivery notes’ own fields by routes of their own, and a note’s values', async () => {
      const own = { customFields: [] };
      const doc = { setup: own, version: 's1' };
      const { calls, api } = fake(json(doc), json(doc), json(doc), json(doc), json({}, 403));

      expect(await api.getDocumentFields('deliveries')).toEqual(doc);
      expect(await api.saveDocumentFields('deliveries', own, 's1')).toEqual({ kind: 'saved', doc });
      expect(await api.getClientDocumentFields('binh-an', 'deliveries')).toEqual(doc);
      expect(await api.setClientDocumentFields('binh-an', 'deliveries', own, 's1')).toEqual({
        kind: 'saved',
        doc,
      });
      const id = newFiledId('deliveries', '2026-10-28', newId());
      await expect(api.saveDeliveryFields(id, { version: 's1', extra: {} })).rejects.toMatchObject({
        status: 403,
      });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/delivery-fields'],
        ['PUT', '/api/delivery-fields'],
        ['GET', '/api/operator/clients/binh-an/delivery-fields'],
        ['PUT', '/api/operator/clients/binh-an/delivery-fields'],
        ['POST', `/api/deliveries/${id}/fields`],
      ]);
    });

    it('reads and writes a client’s customers’ own fields as the operator, in the root’s place, a moved version being a conflict', async () => {
      const own = { customFields: [] };
      const doc = { setup: own, version: 's1' };
      const { calls, api } = fake(json(doc), json(doc), json({}, 409), json({}, 404));

      expect(await api.getClientCustomerSetup('binh-an')).toEqual(doc);
      expect(await api.setClientCustomerSetup('binh-an', own, 's1')).toEqual({
        kind: 'saved',
        doc,
      });
      expect(await api.setClientCustomerSetup('binh-an', own, 's0')).toEqual({ kind: 'conflict' });
      await expect(api.getClientCustomerSetup('nobody')).rejects.toMatchObject({ status: 404 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/operator/clients/binh-an/customer-setup'],
        ['PUT', '/api/operator/clients/binh-an/customer-setup'],
        ['PUT', '/api/operator/clients/binh-an/customer-setup'],
        ['GET', '/api/operator/clients/nobody/customer-setup'],
      ]);
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ setup: own, version: 's1' });
      expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    });

    it('reads and writes a client’s code formats as the operator, by a route each, marks a prefix taken on the error, and a conflict is a result', async () => {
      const setup = { numbering: { prefix: 'SO-', digits: 4 } };
      const doc = { setup, version: 's1' };
      const { calls, api } = fake(
        json(doc),
        json(doc),
        json({}, 409),
        json({ error: 'Bad request', details: 'prefix-taken' }, 400),
        json({}, 404),
        json(doc),
      );

      expect(await api.getClientDocumentSetup('binh-an', 'orders')).toEqual(doc);
      expect(await api.setClientDocumentSetup('binh-an', 'orders', setup, 's1')).toEqual({
        kind: 'saved',
        doc,
      });
      expect(await api.setClientDocumentSetup('binh-an', 'orders', setup, 's0')).toEqual({
        kind: 'conflict',
      });
      await expect(
        api.setClientDocumentSetup('binh-an', 'deliveries', setup, 's1'),
      ).rejects.toMatchObject({ status: 400, detail: 'prefix-taken' });
      await expect(api.getClientDocumentSetup('nobody', 'deliveries')).rejects.toMatchObject({
        status: 404,
      });
      expect(await api.getClientDocumentSetup('binh-an', 'deliveries')).toEqual(doc);
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/operator/clients/binh-an/order-setup'],
        ['PUT', '/api/operator/clients/binh-an/order-setup'],
        ['PUT', '/api/operator/clients/binh-an/order-setup'],
        ['PUT', '/api/operator/clients/binh-an/delivery-setup'],
        ['GET', '/api/operator/clients/nobody/delivery-setup'],
        ['GET', '/api/operator/clients/binh-an/delivery-setup'],
      ]);
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ setup, version: 's1' });
      expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
    });

    it('a client’s customers’ or products’ own fields that the operator cannot save or read are an error with the BFF’s status, never a conflict', async () => {
      const own = { customFields: [] };
      const { api } = fake(json({}, 400), json({}, 404), json({}, 400), json({}, 403));

      await expect(api.setClientCustomerSetup('binh-an', own, 's1')).rejects.toMatchObject({
        status: 400,
      });
      await expect(api.getClientProductSetup('nobody')).rejects.toMatchObject({ status: 404 });
      await expect(api.setClientProductSetup('binh-an', own, 's1')).rejects.toMatchObject({
        status: 400,
      });
      await expect(api.getClientProductSetup('binh-an')).rejects.toMatchObject({ status: 403 });
    });

    it('a staff setup or a list that cannot be read is an error with the BFF’s status', async () => {
      const { api } = fake(json({}, 403), json({}, 503));

      await expect(api.getStaffSetup()).rejects.toMatchObject({ status: 403 });
      await expect(api.staffCopy('')).rejects.toMatchObject({ status: 503 });
    });

    it('adds a person, a code already taken being a result, and reads the first password the root is given', async () => {
      const added = { employee: personDoc, password: 'Abcdef1!', copy };
      const { calls, api } = fake(
        json(added, 201),
        json({}, 409),
        json({ error: 'Conflict', current: personDoc }, 409),
        json({}, 503),
      );
      const request = { name: 'Lan', code: 'EMP-0001', extra: {} };

      expect(await api.addEmployee(request)).toMatchObject({
        kind: 'added',
        reply: { password: 'Abcdef1!', copy },
      });
      expect(await api.addEmployee(request)).toEqual({ kind: 'taken' });
      // a 409 that carries the person is the id pressed again with other content
      expect(await api.addEmployee({ ...request, id })).toMatchObject({
        kind: 'already',
        current: { version: personDoc.version, signIn: personDoc.signIn },
      });
      await expect(api.addEmployee(request)).rejects.toMatchObject({ status: 503 });
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual(request);
      expect(JSON.parse(calls[2]?.init.body as string)).toEqual({ ...request, id });
    });

    it('sends the rows to the import and reads one result for each; a refused row is a result, a refused call an error', async () => {
      const results = [
        { kind: 'added', employee: personDoc.employee },
        { kind: 'refused', reason: 'taken' },
      ];
      const { calls, api } = fake(json({ results }), json({}, 403), json({ results: 1 }));
      const rows = [
        { name: 'Lan', extra: {} },
        { name: 'Hà', code: 'EMP-0002', extra: {} },
      ];

      expect(await api.importEmployees(rows)).toMatchObject({ results });
      await expect(api.importEmployees(rows)).rejects.toMatchObject({ status: 403 });
      await expect(api.importEmployees(rows)).rejects.toMatchObject({ status: null });
      expect(calls[0]?.init.method).toBe('POST');
      expect(calls[0]?.path).toBe('/api/employees/import');
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ rows });
    });

    it('sends each list’s import rows to its own route as JSON', async () => {
      const customer = stamped(CUSTOMER_KIND, { id, code: 'KH-1', name: 'Một', extra: {} });
      const { calls, api } = fake(
        json({ results: [{ kind: 'added', record: customer }] }),
        json({ results: [{ kind: 'refused', reason: 'taken' }] }),
        json({}, 403),
        json({}, 403),
      );
      const rows = [{ code: 'KH-1', name: 'Một', extra: {} }];
      const items = [
        { code: 'VT-1', name: 'Một', unit: 'bao', price: 5000, stocked: true, extra: {} },
      ];

      expect(await api.importCustomers(rows)).toMatchObject({ results: [{ kind: 'added' }] });
      expect(await api.importProducts(items)).toMatchObject({
        results: [{ kind: 'refused', reason: 'taken' }],
      });
      await expect(api.importCustomers(rows)).rejects.toMatchObject({ status: 403 });
      await expect(api.importProducts(items)).rejects.toMatchObject({ status: 403 });
      expect(calls.slice(0, 2).map((call) => [call.init.method, call.path])).toEqual([
        ['POST', '/api/customers/import'],
        ['POST', '/api/products/import'],
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ rows });
    });

    it('presses the first setup with its plan, reads what was made, and puts the first question off with a 204; a refusal is an error and an answer that does not read is none', async () => {
      const { calls, api } = fake(
        json({ made: { departments: 3, people: 10 } }),
        json({ made: null }),
        json({}, 503),
        json({ made: 'x' }),
        new Response(null, { status: 204 }),
        json({}, 403),
      );
      const plan = {
        departments: [{ name: 'Kho', people: 4 }],
        numbering: { prefix: 'NV-', digits: 3 },
      };

      expect(await api.firstSetup({ plan })).toEqual({ made: { departments: 3, people: 10 } });
      expect(await api.firstSetup({})).toEqual({ made: null });
      await expect(api.firstSetup({})).rejects.toMatchObject({ status: 503 });
      await expect(api.firstSetup({})).rejects.toMatchObject({ status: null });
      await api.quietFirstSetup('ask');
      await expect(api.quietFirstSetup('names')).rejects.toMatchObject({ status: 403 });
      expect(calls[0]?.init.method).toBe('POST');
      expect(calls[0]?.path).toBe('/api/first-setup');
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ plan });
      expect(calls[4]?.path).toBe('/api/first-setup/quiet');
      expect(JSON.parse(calls[4]?.init.body as string)).toEqual({ quiet: 'ask' });
      expect(JSON.parse(calls[5]?.init.body as string)).toEqual({ quiet: 'names' });
    });

    it('sends the names to the naming route and reads how many were named and skipped; a refused call is an error', async () => {
      const { calls, api } = fake(
        json({ named: 1, skipped: 1 }),
        json({}, 403),
        json({ named: 'x' }),
      );
      const names = [
        { id: 'a', name: 'Lan' },
        { id: 'b', name: 'Hà' },
      ];

      expect(await api.nameStaff(names)).toEqual({ named: 1, skipped: 1 });
      await expect(api.nameStaff(names)).rejects.toMatchObject({ status: 403 });
      await expect(api.nameStaff(names)).rejects.toMatchObject({ status: null });
      expect(calls[0]?.init.method).toBe('PUT');
      expect(calls[0]?.path).toBe('/api/employees/names');
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ names });
    });

    it('an add and an import keep what the BFF marked on their refusal: a full list is told apart from a call too large', async () => {
      const add = { name: 'Một', extra: {} };
      const item = { name: 'Một', unit: 'bao', price: 5000, stocked: true, extra: {} };
      const acts = [
        (api: Api) => api.addEmployee(add),
        (api: Api) => api.addCustomer(add),
        (api: Api) => api.addProduct(item),
        (api: Api) => api.importEmployees([add]),
        (api: Api) => api.importCustomers([{ ...add, code: 'KH-1' }]),
        (api: Api) => api.importProducts([{ ...item, code: 'VT-1' }]),
      ];
      for (const act of acts) {
        const { api } = fake(json({ error: 'full', details: LIST_FULL }, 413), json({}, 413));
        await expect(act(api)).rejects.toMatchObject({ status: 413, detail: LIST_FULL });
        await expect(act(api)).rejects.toMatchObject({ status: 413, detail: null });
      }
    });

    describe('a customer and a product are written by the same calls, each on its own list’s route', () => {
      const copy = { before: '', after: demoId(91) };
      const KINDS = [
        {
          kind: 'customer',
          route: '/api/customers',
          record: stamped(CUSTOMER_KIND, { id, code: 'KH-1', name: 'Một', extra: {} }),
          add: (api: Api) => api.addCustomer({ code: 'KH-1', name: 'Một', extra: {} }),
          save: (api: Api) => api.saveCustomer(id, { version: tag, name: 'Một', extra: {} }),
          remove: (api: Api) => api.deleteCustomer(id, tag),
        },
        {
          kind: 'product',
          route: '/api/products',
          record: {
            id,
            code: 'VT-1',
            name: 'Một',
            unit: 'bao',
            price: 5000,
            stocked: true,
            extra: {},
            // a record as the server writes it carries the newest form
            schemaVersion: newestOf(PRODUCT_KIND),
          },
          add: (api: Api) =>
            api.addProduct({ name: 'Một', unit: 'bao', price: 5000, stocked: true, extra: {} }),
          save: (api: Api) =>
            api.saveProduct(id, {
              version: tag,
              name: 'Một',
              unit: 'bao',
              price: 5000,
              stocked: true,
              extra: {},
            }),
          remove: (api: Api) => api.deleteProduct(id, tag),
        },
      ];

      it.each(KINDS)(
        'adds a $kind, a code its list holds being a result and any other refusal an error',
        async ({ route, record, add }) => {
          const doc = { v: tag, record };
          const { calls, api } = fake(
            json({ ...doc, copy }),
            json({}, 409),
            json({ error: 'Conflict', current: doc }, 409),
            json({}, 503),
          );

          expect(await add(api)).toEqual({ kind: 'added', doc, copy });
          expect(await add(api)).toEqual({ kind: 'taken' });
          // a 409 that carries the record is the id pressed again with other content
          expect(await add(api)).toEqual({ kind: 'already', current: doc });
          await expect(add(api)).rejects.toMatchObject({ status: 503 });
          expect(calls.map((call) => [call.init.method, call.path])).toEqual(
            Array.from({ length: 4 }, () => ['POST', route]),
          );
        },
      );

      it.each(KINDS)(
        'saves a $kind over the version read: a newer one is a result that carries it, and one that cannot be read an error',
        async ({ route, record, save }) => {
          const doc = { v: tag, record };
          const { calls, api } = fake(
            json({ ...doc, copy }),
            json({ error: 'Conflict', current: doc }, 409),
            json({ error: 'Conflict' }, 409),
            json({}, 503),
          );

          expect(await save(api)).toEqual({ kind: 'saved', doc, copy });
          expect(await save(api)).toEqual({ kind: 'conflict', current: doc });
          await expect(save(api)).rejects.toMatchObject({ status: 409 });
          await expect(save(api)).rejects.toMatchObject({ status: 503 });
          expect(calls.map((call) => [call.init.method, call.path])).toEqual(
            Array.from({ length: 4 }, () => ['PUT', `${route}/${id}`]),
          );
          expect(JSON.parse(calls[0]?.init.body as string)).toMatchObject({ version: tag });
        },
      );

      it.each(KINDS)(
        'deletes a $kind for good over the version read: the marked 404 is the same end and says nothing of the list, a newer one a result, any other 404 or refusal an error',
        async ({ route, record, remove }) => {
          const doc = { v: tag, record };
          const { calls, api } = fake(
            json({ copy }),
            json({ error: 'Conflict', current: doc }, 409),
            json({ details: RECORD_DELETED }, 404),
            json({}, 404),
            json({}, 403),
          );

          expect(await remove(api)).toEqual({ kind: 'deleted', copy });
          expect(await remove(api)).toEqual({ kind: 'conflict', current: doc });
          expect(await remove(api)).toEqual({ kind: 'deleted', copy: null });
          await expect(remove(api)).rejects.toMatchObject({ status: 404 });
          await expect(remove(api)).rejects.toMatchObject({ status: 403 });
          expect(calls.map((call) => [call.init.method, call.path])).toEqual(
            Array.from({ length: 5 }, () => ['DELETE', `${route}/${id}`]),
          );
          expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ version: tag });
        },
      );
    });

    it('saves a person over the version read, and a moved record is a conflict, not an error', async () => {
      const { calls, api } = fake(
        json(savedDoc),
        json({ current: personDoc }, 409),
        json({}, 409),
        json({}, 400),
      );
      const request = { version: 'e1', name: 'Lan', extra: {} };

      expect(await api.saveEmployee(id, request)).toMatchObject({
        kind: 'saved',
        doc: { version: 'e1', copy },
      });
      expect(await api.saveEmployee(id, request)).toEqual(conflict);
      // a refusal that carries no newer person is no conflict the page can show
      await expect(api.saveEmployee(id, request)).rejects.toMatchObject({ status: 409 });
      await expect(api.saveEmployee(id, request)).rejects.toMatchObject({ status: 400 });
      expect(calls[0]?.init.method).toBe('PUT');
      expect(calls[0]?.path).toBe(`/api/employees/${id}`);
    });

    it('gives a password typed or asked for, and reads the password shown once', async () => {
      const { calls, api } = fake(
        json({ password: 'Abcdef1!' }),
        json({ password: 'Made-1a!' }),
        json({}, 403),
      );

      expect(await api.setPassword(id, 'Abcdef1!')).toEqual({ password: 'Abcdef1!' });
      expect(await api.setPassword(id, null)).toEqual({ password: 'Made-1a!' });
      await expect(api.setPassword(id, null)).rejects.toMatchObject({ status: 403 });
      expect(calls.map((call) => call.init.body)).toEqual([
        '{"password":"Abcdef1!"}',
        '{"password":null}',
        '{"password":null}',
      ]);
      expect(calls[0]?.path).toBe(`/api/employees/${id}/password`);
    });

    it('archives a person over the version read, and a moved record is a conflict', async () => {
      const { calls, api } = fake(json(savedDoc), json({ current: personDoc }, 409), json({}, 500));

      expect(await api.archiveEmployee(id, 'e1')).toMatchObject({
        kind: 'archived',
        doc: { version: 'e1', copy },
      });
      expect(await api.archiveEmployee(id, 'e0')).toEqual(conflict);
      await expect(api.archiveEmployee(id, 'e1')).rejects.toMatchObject({ status: 500 });
      expect(calls[0]?.init).toMatchObject({ method: 'POST', body: '{"version":"e1"}' });
      expect(calls[0]?.path).toBe(`/api/employees/${id}/archive`);
    });

    it('switches a person back on over the version read, and a moved record is a conflict', async () => {
      const { calls, api } = fake(json(savedDoc), json({ current: personDoc }, 409), json({}, 500));

      expect(await api.restoreEmployee(id, 'e1')).toMatchObject({
        kind: 'restored',
        doc: { version: 'e1', copy },
      });
      expect(await api.restoreEmployee(id, 'e0')).toEqual(conflict);
      await expect(api.restoreEmployee(id, 'e1')).rejects.toMatchObject({ status: 500 });
      expect(calls[0]?.init).toMatchObject({ method: 'POST', body: '{"version":"e1"}' });
      expect(calls[0]?.path).toBe(`/api/employees/${id}/restore`);
    });

    it('deletes a person over the version read: the answer and the marked 404 are both the end, any other 404 an error, a moved record a conflict', async () => {
      const { calls, api } = fake(
        json({ copy }),
        json({ details: RECORD_DELETED }, 404),
        json({}, 404),
        json({ current: personDoc }, 409),
        json({}, 500),
      );

      expect(await api.deleteEmployee(id, 'e1')).toEqual({ kind: 'deleted', copy });
      expect(await api.deleteEmployee(id, 'e1')).toEqual({ kind: 'deleted', copy: null });
      await expect(api.deleteEmployee(id, 'e1')).rejects.toMatchObject({ status: 404 });
      expect(await api.deleteEmployee(id, 'e0')).toEqual(conflict);
      await expect(api.deleteEmployee(id, 'e1')).rejects.toMatchObject({ status: 500 });
      expect(calls[0]?.init).toMatchObject({ method: 'POST', body: '{"version":"e1"}' });
      expect(calls[0]?.path).toBe(`/api/employees/${id}/delete`);
    });

    it('says a code another person holds by the mark the refusal carries, on a save that carries the code', async () => {
      const { calls, api } = fake(
        json({ error: 'That code is taken', details: 'code-taken' }, 409),
        json({ error: 'That code is taken' }, 409),
        json({ current: personDoc }, 409),
      );
      const request = { version: 'e1', name: 'Lan', code: 'USR-1', extra: {} };

      await expect(api.saveEmployee(id, request)).rejects.toMatchObject({
        status: 409,
        detail: 'code-taken',
      });
      await expect(api.saveEmployee(id, request)).rejects.toMatchObject({
        status: 409,
        detail: null,
      });
      expect(await api.saveEmployee(id, request)).toEqual(conflict);
      expect(calls[0]?.init).toMatchObject({ method: 'PUT', body: JSON.stringify(request) });
    });

    it('C: gives a person an email over the version read, a 409 with the newer person being a moved version and any other 409 an email taken', async () => {
      const { calls, api } = fake(
        json({ ...savedDoc, employee: { ...person, email: 'lan@minh-phat.example' } }),
        json({ current: personDoc }, 409),
        json({ error: 'That email is taken' }, 409),
        new Response('not json', { status: 409 }),
        json({}, 403),
      );
      const request = { version: 'e1', email: 'Lan@Minh-Phat.Example' };

      expect(await api.setEmail(id, request)).toMatchObject({
        kind: 'set',
        doc: { employee: { email: 'lan@minh-phat.example' } },
      });
      expect(await api.setEmail(id, request)).toEqual(conflict);
      expect(await api.setEmail(id, request)).toEqual({ kind: 'taken' });
      expect(await api.setEmail(id, request)).toEqual({ kind: 'taken' });
      await expect(api.setEmail(id, request)).rejects.toMatchObject({ status: 403 });
      expect(calls[0]?.init).toMatchObject({ method: 'PUT', body: JSON.stringify(request) });
      expect(calls[0]?.path).toBe(`/api/employees/${id}/email`);
    });

    it('asks for an invitation for one person at its own address and reads its link and end', async () => {
      const issued = {
        link: `/login?invite=${id}.${'a'.repeat(32)}&client-code=minh-phat`,
        expiresAt: 5,
      };
      const { calls, api } = fake(json(issued), json({}, 403));

      expect(await api.issueInvite(id)).toEqual(issued);
      await expect(api.issueInvite(id)).rejects.toMatchObject({ status: 403 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/employees/${id}/invite`],
        ['POST', `/api/employees/${id}/invite`],
      ]);
    });

    it('gives and turns off a customer’s link at the customer’s address', async () => {
      const issued = { link: `/track?client-code=minh-phat#${id}.${link}`, endsAt: 5 };
      const { calls, api } = fake(
        json(issued),
        json({}),
        json({}, 403),
        json({}, 403),
        json({ error: 'Bad request', details: TRACKING_OFF }, 400),
      );

      expect(await api.giveTrackingLink(id)).toEqual(issued);
      await api.removeTrackingLink(id);
      await expect(api.giveTrackingLink(id)).rejects.toMatchObject({ status: 403 });
      await expect(api.removeTrackingLink(id)).rejects.toMatchObject({ status: 403 });
      await expect(api.giveTrackingLink(id)).rejects.toMatchObject({ detail: TRACKING_OFF });
      expect(calls.slice(0, 2).map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/customers/${id}/link`],
        ['DELETE', `/api/customers/${id}/link`],
      ]);
    });

    it('asks for a customer’s orders by the link alone: nothing the device holds is sent', async () => {
      const shown = { customer: 'A', orders: [] };
      const { calls, api } = fake(json(doc), json(shown), json({}, 404), json({}, 401));

      await api.getTrackedShop('an-sport');
      expect(await api.getTracked('an-sport', `${id}.${link}`)).toEqual(shown);
      await expect(api.getTrackedShop('nobody')).rejects.toMatchObject({ status: 404 });
      await expect(api.getTracked('an-sport', 'gone')).rejects.toMatchObject({ status: 401 });
      // beside the company and the link, the page's forms header alone: no device id and no kept handle
      const sent = calls.slice(0, 2).map((call) => {
        const { 'x-page-forms': _forms, ...rest } = Object.fromEntries(headersOf(call));
        return rest;
      });
      expect(calls.slice(0, 2).map((call) => call.path)).toEqual(['/api/config', '/api/track']);
      expect(sent[0]).toEqual({ 'x-client-code': 'an-sport' });
      expect(sent[1]).toEqual({ 'x-client-code': 'an-sport', 'x-auth-id': `${id}.${link}` });
    });

    it('C: asks for a QR code for one person and reads its link and end; signs a phone in by it, a refusal being a 401 for the page to say', async () => {
      const issued = {
        link: `/login?client-code=minh-phat&qr=${id}.${'a'.repeat(32)}`,
        expiresAt: 5,
      };
      const session = {
        authId: 'device-0001.secret',
        expiresAt: 9,
        user: { name: 'Lan', root: false, permissions: {} },
      };
      const { calls, api } = fake(json(issued), json({}, 403), json(session), json({}, 401));

      expect(await api.issueQr(id)).toEqual(issued);
      await expect(api.issueQr(id)).rejects.toMatchObject({ status: 403 });
      expect(await api.signInQr(id, 'a'.repeat(32))).toEqual(session);
      await expect(api.signInQr(id, 'b'.repeat(32))).rejects.toMatchObject({ status: 401 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/employees/${id}/qr`],
        ['POST', `/api/employees/${id}/qr`],
        ['POST', '/api/auth/sign-in-qr'],
        ['POST', '/api/auth/sign-in-qr'],
      ]);
      expect(calls[2]?.init.body).toBe(JSON.stringify({ id, secret: 'a'.repeat(32) }));
    });

    it('C: asks the door which sign-in methods the company has on, with no session, and says nothing else', async () => {
      const { calls, api } = fake(
        json({ qr: true }),
        json({ code: true, email: false, qr: false, passkey: true }),
        json({}, 503),
      );

      // an older BFF's QR alone reads as the other three on
      expect(await api.signInMethods()).toEqual({
        code: true,
        email: true,
        qr: true,
        passkey: true,
      });
      expect(await api.signInMethods()).toEqual({
        code: true,
        email: false,
        qr: false,
        passkey: true,
      });
      await expect(api.signInMethods()).rejects.toMatchObject({ status: 503 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/auth/methods'],
        ['GET', '/api/auth/methods'],
        ['GET', '/api/auth/methods'],
      ]);
    });

    it('C: asks a company for its passkey options, none where the company has them off, and signs in by one, a refusal being a 401 for the page to say', async () => {
      const offered = { options: { challenge: 'c' }, token: 't' };
      const session = {
        authId: 'device-0001.secret',
        expiresAt: 9,
        user: { name: 'Lan', root: false, permissions: {} },
      };
      const response = {
        id: 'k',
        rawId: 'k',
        type: 'public-key' as const,
        response: {},
        clientExtensionResults: {},
      };
      const { calls, api } = fake(
        json(offered),
        json({}, 404),
        json({}, 503),
        json(session),
        json({}, 401),
      );

      expect(await api.passkeyOptions()).toEqual(offered);
      expect(await api.passkeyOptions()).toBeNull();
      await expect(api.passkeyOptions()).rejects.toMatchObject({ status: 503 });
      expect(await api.passkeySignIn({ token: 't', response })).toEqual(session);
      await expect(api.passkeySignIn({ token: 't', response })).rejects.toMatchObject({
        status: 401,
      });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', '/api/auth/passkey/options'],
        ['POST', '/api/auth/passkey/options'],
        ['POST', '/api/auth/passkey/options'],
        ['POST', '/api/auth/passkey/sign-in'],
        ['POST', '/api/auth/passkey/sign-in'],
      ]);
      expect(calls[3]?.init.body).toBe(JSON.stringify({ token: 't', response }));
    });

    it('C: asks for the options of one’s own passkey and adds it, a 403 being a session too old and a 404 passkeys switched off, for the page to say', async () => {
      const offered = { options: { challenge: 'c' }, token: 't' };
      const response = {
        id: 'k',
        rawId: 'k',
        type: 'public-key' as const,
        response: {},
        clientExtensionResults: {},
      };
      const { calls, api } = fake(json(offered), json({}, 404), json({}), json({}, 403));

      expect(await api.ownPasskeyOptions()).toEqual({ kind: 'options', reply: offered });
      await expect(api.ownPasskeyOptions()).rejects.toMatchObject({ status: 404 });
      await api.ownPasskeyAdd({ token: 't', response });
      await expect(api.ownPasskeyAdd({ token: 't', response })).rejects.toMatchObject({
        status: 403,
      });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', '/api/auth/passkey/add-options'],
        ['POST', '/api/auth/passkey/add-options'],
        ['POST', '/api/auth/passkey/add'],
        ['POST', '/api/auth/passkey/add'],
      ]);
      expect(calls[2]?.init.body).toBe(JSON.stringify({ token: 't', response }));
    });

    it('C: sends the current password for one’s own passkey’s options: a 403 to it is a wrong one, a 429 the wait, and a 403 with none sent is a session too old', async () => {
      const offered = { options: { challenge: 'c' }, token: 't' };
      const { calls, api } = fake(
        json(offered),
        json({ error: 'Forbidden' }, 403),
        json({ error: 'Wait', waitSeconds: 45 }, 429),
        json({}, 429),
        json({ error: 'Forbidden' }, 403),
      );

      expect(await api.ownPasskeyOptions('Old-password-1!')).toEqual({
        kind: 'options',
        reply: offered,
      });
      expect(await api.ownPasskeyOptions('wrong')).toEqual({ kind: 'wrong' });
      expect(await api.ownPasskeyOptions('p')).toEqual({ kind: 'wait', seconds: 45 });
      await expect(api.ownPasskeyOptions('p')).rejects.toMatchObject({ status: 429 });
      await expect(api.ownPasskeyOptions()).rejects.toMatchObject({ status: 403 });
      expect(calls[0]?.init.body).toBe(JSON.stringify({ current: 'Old-password-1!' }));
      expect(calls[4]?.init.body).toBeNull();
    });

    it('C: lists one’s own passkeys, a 404 being passkeys switched off, and removes one by its id, the answer holding the session that replaces the one held', async () => {
      const item = {
        id: 'k',
        name: 'iPhone · Safari',
        addedAt: 1,
        lastUsedAt: null,
        current: true,
      };
      const session = {
        authId: 'a',
        expiresAt: 2,
        user: { name: 'x', root: false, permissions: {} },
      };
      const { calls, api } = fake(
        json({ passkeys: [item] }),
        json({}, 404),
        json({ passkeys: [], session }),
        json({}, 404),
        json({ passkeys: [{ ...item, name: 'Mine' }] }),
        json({}, 400),
      );

      expect(await api.ownPasskeys()).toEqual([item]);
      await expect(api.ownPasskeys()).rejects.toMatchObject({ status: 404 });
      expect(await api.ownPasskeyRemove('k')).toEqual({ passkeys: [], session });
      await expect(api.ownPasskeyRemove('k')).rejects.toMatchObject({ status: 404 });
      expect(await api.ownPasskeyRename('k', 'Mine')).toEqual([{ ...item, name: 'Mine' }]);
      await expect(api.ownPasskeyRename('k', '')).rejects.toMatchObject({ status: 400 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/auth/passkeys'],
        ['GET', '/api/auth/passkeys'],
        ['DELETE', '/api/auth/passkeys/k'],
        ['DELETE', '/api/auth/passkeys/k'],
        ['PUT', '/api/auth/passkeys/k'],
        ['PUT', '/api/auth/passkeys/k'],
      ]);
      expect(calls[4]?.init.body).toBe(JSON.stringify({ name: 'Mine' }));
    });

    it('C: reads a person’s passkey count and removes all of them, for the root, the answer being the count left', async () => {
      const id = demoId(1);
      const { calls, api } = fake(
        json({ count: 2 }),
        json({ count: 0 }),
        json({}, 403),
        json({}, 403),
      );

      expect(await api.personPasskeys(id)).toBe(2);
      expect(await api.removePersonPasskeys(id)).toBe(0);
      await expect(api.personPasskeys(id)).rejects.toMatchObject({ status: 403 });
      await expect(api.removePersonPasskeys(id)).rejects.toMatchObject({ status: 403 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', `/api/employees/${id}/passkeys`],
        ['DELETE', `/api/employees/${id}/passkeys`],
        ['GET', `/api/employees/${id}/passkeys`],
        ['DELETE', `/api/employees/${id}/passkeys`],
      ]);
    });

    it('C: reads a page of a person’s history, the cursor carried as `after`, and reads a newer one whole, a field more and an act it has no word for, and refuses an answer in no known shape or a refusal', async () => {
      const id = demoId(1);
      const line = { id: 'a', action: 'employee.save', by: 'Lan', at: '2026-11-28T10:00:00.000Z' };
      const { calls, api } = fake(
        json({ lines: [line], next: 'c u/r' }),
        json({ lines: [], next: null }),
        json({
          lines: [
            { ...line, value: '0901' },
            { ...line, id: 'b', action: 'later.act' },
          ],
          next: null,
        }),
        json({ lines: 'none', next: null }),
        json({}, 503),
      );

      expect(await api.personHistory(id)).toEqual({ lines: [line], next: 'c u/r' });
      expect(await api.personHistory(id, 'c u/r')).toEqual({ lines: [], next: null });
      expect(await api.personHistory(id)).toEqual({
        lines: [
          { ...line, value: '0901' },
          { ...line, id: 'b', action: 'later.act' },
        ],
        next: null,
      });
      await expect(api.personHistory(id)).rejects.toMatchObject({ status: null });
      await expect(api.personHistory(id)).rejects.toMatchObject({ status: 503 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', `/api/employees/${id}/history`],
        ['GET', `/api/employees/${id}/history?after=c%20u%2Fr`],
        ['GET', `/api/employees/${id}/history`],
        ['GET', `/api/employees/${id}/history`],
        ['GET', `/api/employees/${id}/history`],
      ]);
    });

    it('C: reads a page of what a person did the same way, from its own route, whole with a field more, and refuses an answer in no known shape', async () => {
      const id = demoId(1);
      const line = { id: 'a', action: 'customer.save', at: '2026-11-28T10:00:00.000Z' };
      const { calls, api } = fake(
        json({ lines: [line], next: 'c u/r' }),
        json({ lines: [{ ...line, name: 'Acme' }], next: null }),
        json({ lines: 'none', next: null }),
        json({}, 503),
      );

      expect(await api.personHistoryBy(id, 'c u/r')).toEqual({ lines: [line], next: 'c u/r' });
      expect(await api.personHistoryBy(id)).toEqual({
        lines: [{ ...line, name: 'Acme' }],
        next: null,
      });
      await expect(api.personHistoryBy(id)).rejects.toMatchObject({ status: null });
      await expect(api.personHistoryBy(id)).rejects.toMatchObject({ status: 503 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', `/api/employees/${id}/history/by?after=c%20u%2Fr`],
        ['GET', `/api/employees/${id}/history/by`],
        ['GET', `/api/employees/${id}/history/by`],
        ['GET', `/api/employees/${id}/history/by`],
      ]);
    });

    it('C: reads whether one holds a password and since when from the password’s route, and refuses an answer in no known shape and any refusal', async () => {
      const { calls, api } = fake(
        json({ held: true, setAt: 5 }),
        json({ held: false, setAt: null }),
        json({ held: 'yes', setAt: 5 }),
        json({}, 401),
      );

      expect(await api.ownPassword()).toEqual({ held: true, setAt: 5 });
      expect(await api.ownPassword()).toEqual({ held: false, setAt: null });
      await expect(api.ownPassword()).rejects.toMatchObject({ status: null });
      await expect(api.ownPassword()).rejects.toMatchObject({ status: 401 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual(
        Array.from({ length: 4 }, () => ['GET', '/api/auth/password']),
      );
    });

    it('C: reads one’s own photo from the route with no id, and refuses an answer in no known shape and any refusal', async () => {
      const photo = 'data:image/png;base64,AAAA';
      const { calls, api } = fake(
        json({ photo, version: 'p1' }),
        json({ photo: 7 }),
        json({}, 403),
      );

      expect(await api.ownPhoto()).toEqual({ photo, version: 'p1' });
      await expect(api.ownPhoto()).rejects.toMatchObject({ status: null });
      await expect(api.ownPhoto()).rejects.toMatchObject({ status: 403 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual(
        Array.from({ length: 3 }, () => ['GET', '/api/auth/me/photo']),
      );
    });

    it('C: reads one’s own last acts from the route with no id, whole with a field more, and refuses an answer in no known shape and any other refusal', async () => {
      const line = { id: 'a', action: 'customer.save', at: '2026-11-28T10:00:00.000Z' };
      const { calls, api } = fake(
        json({ lines: [line] }),
        json({ lines: [line], next: null }),
        json({ lines: 'none' }),
        json({}, 401),
      );

      expect(await api.ownActs()).toEqual({ lines: [line] });
      expect((await api.ownActs()).lines).toEqual([line]);
      await expect(api.ownActs()).rejects.toMatchObject({ status: null });
      await expect(api.ownActs()).rejects.toMatchObject({ status: 401 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual(
        Array.from({ length: 4 }, () => ['GET', '/api/auth/me/acts']),
      );
    });

    it('C: sends a company’s sign-up, a 409 being every address its name makes taken, and any other refusal an error, the 503 of a full queue among them', async () => {
      const request = { name: 'Phú Quý', contactName: 'An', contactPhone: '0901234567' };
      const { calls, api } = fake(
        json({ code: 'phu-quy' }, 201),
        json({}, 409),
        json({}, 503),
        json({ nothing: true }, 201),
      );

      expect(await api.signUp(request)).toEqual({ kind: 'sent', code: 'phu-quy' });
      expect(await api.signUp(request)).toEqual({ kind: 'taken' });
      await expect(api.signUp(request)).rejects.toMatchObject({ status: 503, bff: true });
      await expect(api.signUp(request)).rejects.toMatchObject({ status: null });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', '/api/sign-up'],
        ['POST', '/api/sign-up'],
        ['POST', '/api/sign-up'],
        ['POST', '/api/sign-up'],
      ]);
      expect(calls[0]?.init.body).toBe(JSON.stringify(request));
    });

    it('C: lists the waiting companies, approves one (a 409 being the address made meanwhile) and refuses one, each as the operator', async () => {
      const waiting = {
        code: 'son-ha',
        name: 'Sơn Hà',
        contactName: 'An',
        contactPhone: '0903',
        sentAt: 1,
      };
      const { calls, api } = fake(
        json({}, 401),
        json({ signUps: [waiting] }),
        json({ link: '/login?client-code=son-ha', password: 'k7@Qm4xT!p2W' }),
        json({ link: '/login?client-code=son-ha' }),
        json({}, 409),
        json({}, 503),
        new Response(null, { status: 204 }),
        json({}, 404),
      );

      await expect(api.listSignUps()).rejects.toMatchObject({ status: 401 });
      expect(await api.listSignUps()).toEqual([waiting]);
      expect(await api.approveSignUp('son-ha')).toEqual({
        kind: 'approved',
        link: '/login?client-code=son-ha',
        password: 'k7@Qm4xT!p2W',
      });
      // An older BFF, which kept her own password, answers none.
      expect(await api.approveSignUp('son-ha')).toEqual({
        kind: 'approved',
        link: '/login?client-code=son-ha',
        password: null,
      });
      expect(await api.approveSignUp('son-ha')).toEqual({ kind: 'taken' });
      await expect(api.approveSignUp('son-ha')).rejects.toMatchObject({ status: 503 });
      await api.refuseSignUp('son-ha');
      await expect(api.refuseSignUp('son-ha')).rejects.toMatchObject({ status: 404 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['GET', '/api/operator/sign-ups'],
        ['GET', '/api/operator/sign-ups'],
        ['POST', '/api/operator/sign-ups/son-ha/approve'],
        ['POST', '/api/operator/sign-ups/son-ha/approve'],
        ['POST', '/api/operator/sign-ups/son-ha/approve'],
        ['POST', '/api/operator/sign-ups/son-ha/approve'],
        ['DELETE', '/api/operator/sign-ups/son-ha'],
        ['DELETE', '/api/operator/sign-ups/son-ha'],
      ]);
    });

    it('C: a settings read that fails otherwise than with a 404 is an error with its status', async () => {
      const { api } = fake(json({}, 503));

      await expect(api.getConfig()).rejects.toMatchObject({ status: 503, detail: null });
    });

    it('C: reads what a 404 of the settings marks, "waiting" for a company waiting for approval, and none where the answer marks nothing', async () => {
      const { api } = fake(
        json({ error: 'Not found', details: 'waiting' }, 404),
        json({ error: 'Not found' }, 404),
        new Response('gone', { status: 404 }),
      );

      await expect(api.getConfig()).rejects.toMatchObject({ status: 404, detail: 'waiting' });
      await expect(api.getConfig()).rejects.toMatchObject({ status: 404, detail: null });
      await expect(api.getConfig()).rejects.toMatchObject({ status: 404, detail: null });
    });

    it('C: a 429 in the back end’s wait shape is a wait, on the sign-in and on one’s own password, and a 429 of any other shape is an error with no wait', async () => {
      const wait = { error: 'Wait', waitSeconds: 45 };
      const { api } = fake(
        json(wait, 429),
        new Response('Too Many Requests', { status: 429 }),
        json(wait, 429),
        json({}, 429),
      );

      await expect(api.signIn('root', 'x')).rejects.toMatchObject({ status: 429, waitSeconds: 45 });
      await expect(api.signIn('root', 'x')).rejects.toMatchObject({
        status: 429,
        waitSeconds: null,
      });
      expect(await api.changePassword('Old-1!', 'New-password-2@')).toEqual({
        kind: 'wait',
        seconds: 45,
      });
      await expect(api.changePassword('Old-1!', 'New-password-2@')).rejects.toMatchObject({
        status: 429,
        waitSeconds: null,
      });
    });

    it('C: changes one’s own password giving the current one, a 403 being a current password that is wrong and any other failure an error', async () => {
      const session = {
        authId: 'device-0001.fresh',
        expiresAt: 9,
        user: { name: 'Lan', root: false, permissions: {} },
      };
      const { calls, api } = fake(json(session), json({}, 403), json({}, 400));

      expect(await api.changePassword('Old-password-1!', 'New-password-2@')).toEqual({
        kind: 'changed',
        session,
      });
      expect(await api.changePassword('Wrong-1!', 'New-password-2@')).toEqual({ kind: 'wrong' });
      await expect(api.changePassword('Old-password-1!', 'weak')).rejects.toMatchObject({
        status: 400,
      });
      expect(calls[0]?.init).toMatchObject({
        method: 'PUT',
        body: JSON.stringify({ current: 'Old-password-1!', password: 'New-password-2@' }),
      });
      expect(calls[0]?.path).toBe('/api/auth/password');
    });

    it('asks for one’s own QR code giving the current password: a 403 is a wrong one, but the switch’s marked one and any other failure errors', async () => {
      const issued = { link: '/login?client-code=minh-phat&qr=a.b', expiresAt: 5 };
      const { calls, api } = fake(
        json(issued),
        json({ error: 'Forbidden' }, 403),
        json({ error: 'Forbidden', details: 'qr-off' }, 403),
        json({ error: 'Wait', waitSeconds: 45 }, 429),
        json({}, 429),
        json({}, 503),
      );

      expect(await api.issueOwnQr('Old-password-1!')).toEqual({ kind: 'issued', reply: issued });
      expect(await api.issueOwnQr('wrong')).toEqual({ kind: 'wrong' });
      await expect(api.issueOwnQr('p')).rejects.toMatchObject({ status: 403 });
      expect(await api.issueOwnQr('p')).toEqual({ kind: 'wait', seconds: 45 });
      await expect(api.issueOwnQr('p')).rejects.toMatchObject({ status: 429 });
      await expect(api.issueOwnQr('p')).rejects.toMatchObject({ status: 503 });
      expect(calls[0]?.init).toMatchObject({
        method: 'POST',
        body: JSON.stringify({ current: 'Old-password-1!' }),
      });
      expect(calls[0]?.path).toBe('/api/auth/qr');
    });

    it('reads a person’s photo with its version and saves one over the version read, a moved version being a conflict', async () => {
      const photo = 'data:image/png;base64,AAAA';
      const { calls, api } = fake(
        json({ photo, version: 'p1' }),
        json({ photo: null, version: '' }),
        json({ photo, version: 'p2' }),
        json({ current: { photo, version: 'p3' } }, 409),
        json({}, 409),
        new Response('not json', { status: 409 }),
        json({}, 413),
        json({ photo: 7, version: 'p3' }),
        json({}, 404),
      );

      expect(await api.getPhoto(id)).toEqual({ photo, version: 'p1' });
      expect(await api.getPhoto(id)).toEqual({ photo: null, version: '' });
      expect(await api.savePhoto(id, { photo, version: 'p1' })).toEqual({
        kind: 'saved',
        reply: { photo, version: 'p2' },
      });
      // a 409 carries the photo as it is now; one with none leaves the page to read it again
      expect(await api.savePhoto(id, { photo, version: 'p1' })).toEqual({
        kind: 'conflict',
        current: { photo, version: 'p3' },
      });
      for (let answer = 0; answer < 2; answer++) {
        expect(await api.savePhoto(id, { photo, version: 'p1' })).toEqual({
          kind: 'conflict',
          current: null,
        });
      }
      await expect(api.savePhoto(id, { photo, version: 'p1' })).rejects.toMatchObject({
        status: 413,
      });
      // a photo that is no text is no usable answer
      await expect(api.savePhoto(id, { photo, version: 'p2' })).rejects.toMatchObject({
        status: null,
      });
      await expect(api.getPhoto(id)).rejects.toMatchObject({ status: 404 });
      expect(calls[0]?.path).toBe(`/api/employees/${id}/photo`);
      expect(calls[2]?.init).toMatchObject({ method: 'PUT' });
    });

    it('takes a photo away over the version read, a moved version being a conflict', async () => {
      const photo = 'data:image/png;base64,AAAA';
      const { calls, api } = fake(
        json({ photo: null, version: '' }),
        json({ current: { photo, version: 'p3' } }, 409),
        json({}, 409),
        new Response('not json', { status: 409 }),
        json({}, 403),
      );

      expect(await api.removePhoto('e1', 'p1')).toEqual({
        kind: 'saved',
        reply: { photo: null, version: '' },
      });
      expect(await api.removePhoto('e1', 'p1')).toEqual({
        kind: 'conflict',
        current: { photo, version: 'p3' },
      });
      for (let answer = 0; answer < 2; answer++) {
        expect(await api.removePhoto('e1', 'p1')).toEqual({ kind: 'conflict', current: null });
      }
      await expect(api.removePhoto('e1', 'p1')).rejects.toMatchObject({ status: 403 });
      expect(calls[0]).toMatchObject({
        path: '/api/employees/e1/photo',
        init: { method: 'DELETE', body: JSON.stringify({ version: 'p1' }) },
      });
    });
  });

  describe('the orders’ and the delivery requests’ calls', () => {
    // the client reads a record with the schema version it was written at, stamped when the file holds none
    const order = { ...DEMO_ORDERS[0], schemaVersion: newestOf(ORDER_KIND) };
    const request = { ...DEMO_DELIVERIES[0], schemaVersion: newestOf(REQUEST_KIND) };
    const orderDoc = { v: demoId(95), record: order };
    const version = demoId(99);
    const requestDoc = { v: demoId(98), record: request };
    const copy = { before: demoId(96), after: demoId(97) };
    const user = { name: 'lan', root: false, permissions: {} };
    const saved = { ...orderDoc, copy, request: null };
    const sent = { ...orderDoc, copy, request: { ...requestDoc, copy } };
    const cancelled = { ...requestDoc, copy, order: { ...orderDoc, copy } };
    const save = {
      customerId: customerIdOf(order.customer) ?? '',
      lines: [{ productId: order.lines[0].productId, quantity: 1 }],
      extra: {},
    };
    const send = {
      id: request.id,
      version,
      driverId: request.driver.id,
      day: request.day,
    };
    /** The first save as the page sends it: the same, with its own id. */
    const first = { ...save, id: order.id };

    it('reads a day’s orders at the version held, whole or "no change"; a refusal is an error with the BFF’s status', async () => {
      const whole = { version, data: { records: [orderDoc] } };
      const { api } = fake(
        json({ moved: { [`orders/${order.day}`]: whole }, left: [], failed: [], user }),
        json({ moved: {}, left: [], failed: [], user }),
        json({}, 400),
      );

      expect(await api.ordersCopy(order.day, '')).toEqual({ changed: true, ...whole });
      expect(await api.ordersCopy(order.day, version)).toEqual({ changed: false, version });
      await expect(api.ordersCopy('nope', '')).rejects.toMatchObject({ status: 400 });
    });

    it('reads who acted on an order, whole, a newer answer with a field or an act more as it is, and refuses an answer in no shape or a refusal', async () => {
      const line = { id: 'a', action: 'order.create', by: null, at: '2026-11-28T10:00:00.000Z' };
      const { calls, api } = fake(
        json({ lines: [line] }),
        json({
          lines: [
            { ...line, total: 5 },
            { ...line, id: 'b', action: 'later.act' },
          ],
        }),
        json({ lines: 'none' }),
        json({}, 503),
      );

      expect(await api.orderHistory(order.id)).toEqual({ lines: [line] });
      expect(await api.orderHistory(order.id)).toEqual({
        lines: [
          { ...line, total: 5 },
          { ...line, id: 'b', action: 'later.act' },
        ],
      });
      await expect(api.orderHistory(order.id)).rejects.toMatchObject({ status: null });
      await expect(api.orderHistory(order.id)).rejects.toMatchObject({ status: 503 });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual(
        Array(4).fill(['GET', `/api/orders/${order.id}/history`]),
      );
    });

    it('own-statuses#8: moves an order to another status with a POST to its own route, and a move the map refuses is an error with its status', async () => {
      const { calls, api } = fake(json(sent), json({}, 409));

      expect(await api.moveOrderStatus(order.id, { version, status: 'left' })).toEqual({
        kind: 'done',
        doc: sent,
      });
      await expect(
        api.moveOrderStatus(order.id, { version, status: 'left' }),
      ).rejects.toMatchObject({ status: 409 });
      expect([calls[0]?.init.method, calls[0]?.path]).toEqual([
        'POST',
        `/api/orders/${order.id}/status`,
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({
        version,
        status: 'left',
      });
    });

    it('failed-back: receives an order’s goods back with a POST to its own route, a 409 that carries the order is a result and one that carries none an error', async () => {
      const { calls, api } = fake(json(sent), json({}, 409));

      expect(await api.receiveOrderBack(order.id, { version })).toEqual({
        kind: 'done',
        doc: sent,
      });
      await expect(api.receiveOrderBack(order.id, { version })).rejects.toMatchObject({
        status: 409,
      });
      expect([calls[0]?.init.method, calls[0]?.path]).toEqual([
        'POST',
        `/api/orders/${order.id}/received-back`,
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ version });
    });

    it('counts an order’s goods and answers what is short with a POST each to its own route', async () => {
      const { calls, api } = fake(json(sent), json(sent));
      const short = [{ productId: order.lines[0].productId, quantity: 1 }];

      expect(await api.countOrder(order.id, { version, short })).toEqual({
        kind: 'done',
        doc: sent,
      });
      expect(await api.answerShort(order.id, { version, answer: 'part' })).toEqual({
        kind: 'done',
        doc: sent,
      });
      expect(calls.map((one) => [one.init.method, one.path])).toEqual([
        ['POST', `/api/orders/${order.id}/count`],
        ['POST', `/api/orders/${order.id}/short`],
      ]);
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ version, answer: 'part' });
    });

    it('order-correct: puts an order right with a PUT to its correct route, and reads its mark and a delivery’s with a POST each, a 409 that carries the record being a result', async () => {
      const lines = [{ productId: order.lines[0].productId, quantity: 2 }];
      const { calls, api } = fake(json(sent), json(sent), json(cancelled), json({}, 409));

      expect(await api.correctOrder(order.id, { version, lines, note: 'Gọi trước' })).toEqual({
        kind: 'done',
        doc: sent,
      });
      expect(await api.seenOrder(order.id, { version })).toEqual({ kind: 'done', doc: sent });
      expect(await api.seenDelivery(request.id, { version })).toEqual({
        kind: 'done',
        doc: cancelled,
      });
      await expect(api.seenOrder(order.id, { version })).rejects.toMatchObject({ status: 409 });
      expect(calls.slice(0, 3).map((one) => [one.init.method, one.path])).toEqual([
        ['PUT', `/api/orders/${order.id}/correct`],
        ['POST', `/api/orders/${order.id}/seen`],
        ['POST', `/api/deliveries/${request.id}/seen`],
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({
        version,
        lines,
        note: 'Gọi trước',
      });
    });

    it('customer-return: returns goods of an order with a POST to its own route, the lines and the version in the body', async () => {
      const { calls, api } = fake(json(sent), json({}, 409));
      const lines = [{ productId: order.lines[0].productId, quantity: 1, good: 0.5 }];

      const id = order.id;
      expect(await api.returnOrder(order.id, { id, version, lines })).toEqual({
        kind: 'done',
        doc: sent,
      });
      await expect(api.returnOrder(order.id, { id, version, lines })).rejects.toMatchObject({
        status: 409,
      });
      expect([calls[0]?.init.method, calls[0]?.path]).toEqual([
        'POST',
        `/api/orders/${order.id}/return`,
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ id, version, lines });
    });

    it('makes an order with a POST, and saves, confirms, sends again and cancels one over the version read, each to its own route', async () => {
      const { calls, api } = fake(
        json(saved, 201),
        json(saved),
        json(sent),
        json(sent),
        json(sent),
        json({}, 400),
        json({}, 403),
        json(saved),
        json({}, 409),
      );

      expect(await api.createOrder(first)).toEqual({ kind: 'done', doc: saved });
      expect(await api.saveOrder(order.id, { ...save, version })).toEqual({
        kind: 'done',
        doc: saved,
      });
      expect(await api.confirmOrder(order.id, send)).toEqual({
        kind: 'done',
        doc: sent,
      });
      expect((await api.sendOrder(order.id, send)).kind).toBe('done');
      expect((await api.cancelOrder(order.id, { version })).kind).toBe('done');
      await expect(api.createOrder(first)).rejects.toMatchObject({ status: 400 });
      await expect(api.cancelOrder(order.id, { version })).rejects.toMatchObject({
        status: 403,
      });
      const path = `/api/orders/${order.id}`;
      expect(calls.slice(0, 5).map((call) => [call.init.method, call.path])).toEqual([
        ['POST', '/api/orders'],
        ['PUT', path],
        ['POST', `${path}/confirm`],
        ['POST', `${path}/send`],
        ['POST', `${path}/cancel`],
      ]);
      // a confirmed order taken back to draft, over the version read; a refusal is an error
      expect(await api.reopenOrder(order.id, { version })).toEqual({ kind: 'done', doc: saved });
      await expect(api.reopenOrder(order.id, { version })).rejects.toMatchObject({ status: 409 });
      expect([calls[7]?.init.method, calls[7]?.path]).toEqual(['POST', `${path}/reopen`]);
      expect(JSON.parse(calls[7]?.init.body as string)).toEqual({ version });
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ ...save, version });
      // the delivery's id is the page's own, sent as it made it
      expect(JSON.parse(calls[2]?.init.body as string)).toEqual(send);
    });

    it('changes an order’s own values with a POST over the version read, to the fields route', async () => {
      const { calls, api } = fake(json(saved));

      expect(await api.saveOrderFields(order.id, { version, extra: { channel: 'Zalo' } })).toEqual({
        kind: 'done',
        doc: saved,
      });
      expect([calls[0]?.init.method, calls[0]?.path]).toEqual([
        'POST',
        `/api/orders/${order.id}/fields`,
      ]);
    });

    it('marks an order urgent and takes the mark off with a POST over the version read, to the urgent route; a refusal is an error', async () => {
      const { calls, api } = fake(json(saved), json(saved), json({}, 409));

      expect(await api.markOrderUrgent(order.id, { version, urgent: true })).toEqual({
        kind: 'done',
        doc: saved,
      });
      expect((await api.markOrderUrgent(order.id, { version, urgent: false })).kind).toBe('done');
      await expect(api.markOrderUrgent(order.id, { version, urgent: true })).rejects.toMatchObject({
        status: 409,
      });

      expect(calls.map((call) => [call.init.method, call.path])).toEqual(
        Array(3).fill(['POST', `/api/orders/${order.id}/urgent`]),
      );
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ version, urgent: true });
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ version, urgent: false });
    });

    it('writes a memo with a POST to the order’s memos and deletes one with a DELETE, each over no version', async () => {
      const { calls, api } = fake(json(saved), json(saved));
      const memo = { id: demoId(9), text: 'kho báo chiều có' };

      expect(await api.addOrderMemo(order.id, memo)).toEqual({ kind: 'done', doc: saved });
      expect((await api.deleteOrderMemo(order.id, memo.id)).kind).toBe('done');

      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/orders/${order.id}/memos`],
        ['DELETE', `/api/orders/${order.id}/memos/${memo.id}`],
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual(memo);
      expect(calls[1]?.init.body).toBeFalsy();
    });

    it('records a payment and cancels one with a POST to the order’s payment routes, each over no version; a refusal is an error', async () => {
      const { calls, api } = fake(json(saved), json(saved), json({}, 403));
      const payment = {
        id: demoId(9),
        amount: 500_000,
        day: '2026-12-20',
        method: 'cash',
      } as const;

      expect(await api.recordPayment(order.id, payment)).toEqual({ kind: 'done', doc: saved });
      expect((await api.cancelPayment(order.id, payment.id, { reason: 'sai' })).kind).toBe('done');
      await expect(api.cancelPayment(order.id, payment.id, {})).rejects.toMatchObject({
        status: 403,
      });

      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/orders/${order.id}/payments`],
        ['POST', `/api/orders/${order.id}/payments/${payment.id}/cancel`],
        ['POST', `/api/orders/${order.id}/payments/${payment.id}/cancel`],
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual(payment);
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ reason: 'sai' });
    });

    it('puts the carrier and code of an order sent right with a POST over the version read', async () => {
      const { calls, api } = fake(json(saved));
      const outside = { how: 'carrier', carrier: 'GHN', code: 'A2' } as const;

      expect((await api.mendCarrier(order.id, { version, outside })).kind).toBe('done');

      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/orders/${order.id}/carrier`],
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ version, outside });
    });

    it('hands an order over outside, and confirms one sent with a carrier delivered, with a POST over the version read to each route; a refusal is an error', async () => {
      const { calls, api } = fake(json(saved), json(saved), json({}, 409));
      const outside = { how: 'carrier', carrier: 'GHN', code: 'A1' } as const;

      expect(await api.sendOrderOutside(order.id, { version, outside })).toEqual({
        kind: 'done',
        doc: saved,
      });
      expect((await api.outsideDelivered(order.id, { version })).kind).toBe('done');
      await expect(api.outsideDelivered(order.id, { version })).rejects.toMatchObject({
        status: 409,
      });

      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/orders/${order.id}/outside`],
        ['POST', `/api/orders/${order.id}/outside-done`],
        ['POST', `/api/orders/${order.id}/outside-done`],
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ version, outside });
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual({ version });
    });

    it('reports a waiting note delivered in its driver’s place with a POST over the order’s version; a refusal is an error', async () => {
      const { calls, api } = fake(json(saved), json({}, 403));

      expect((await api.markDelivered(order.id, { version })).kind).toBe('done');
      await expect(api.markDelivered(order.id, { version })).rejects.toMatchObject({ status: 403 });

      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/orders/${order.id}/delivered`],
        ['POST', `/api/orders/${order.id}/delivered`],
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ version });
    });

    it('sends the delivery’s id the page made, as it made it', async () => {
      const { calls, api } = fake(json(sent));
      const id = newFiledId('deliveries', '2026-11-04', demoId(7));

      await api.sendOrder(order.id, { ...send, id });

      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ ...send, id });
      expect(filedKindOf(id)).toBe('deliveries');
    });

    it('a 400 on a draft’s write keeps what the BFF marked as gone, and a 400 that marks nothing keeps none, and any other refusal of a first save is an error', async () => {
      const lost = demoId(999);
      const { api } = fake(
        json({ error: 'Bad request', details: goneProduct(lost, 'SP-1') }, 400),
        json({ error: 'Bad request', details: GONE_CUSTOMER }, 400),
        json({ error: 'Bad request' }, 400),
        json({ error: 'Bad request', details: goneProduct(lost) }, 400),
        json({}, 500),
      );

      await expect(api.saveOrder(order.id, { ...save, version })).rejects.toMatchObject({
        status: 400,
        detail: goneProduct(lost, 'SP-1'),
      });
      await expect(api.confirmOrder(order.id, send)).rejects.toMatchObject({
        status: 400,
        detail: GONE_CUSTOMER,
      });
      await expect(api.sendOrder(order.id, send)).rejects.toMatchObject({
        status: 400,
        detail: null,
      });
      await expect(api.createOrder(first)).rejects.toMatchObject({
        status: 400,
        detail: goneProduct(lost),
      });
      await expect(api.createOrder(first)).rejects.toMatchObject({ status: 500 });
    });

    it('a 409 on a first save that carries the order is the id pressed again, a result; one that carries none is an error', async () => {
      const { calls, api } = fake(
        json({ error: 'Conflict', current: orderDoc }, 409),
        json({ error: 'Conflict' }, 409),
      );
      const asked = { id: order.id, customerId: save.customerId, lines: save.lines, extra: {} };

      expect(await api.createOrder(asked)).toEqual({
        kind: 'already',
        current: orderDoc,
      });
      await expect(api.createOrder({ ...asked })).rejects.toMatchObject({ status: 409 });
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ ...asked, id: order.id });
    });

    it('a 409 on an order is a conflict that carries the order as it is now, and an error where the answer holds none the schema reads', async () => {
      const { api } = fake(
        json({ error: 'moved', current: orderDoc }, 409),
        json({ error: 'moved', current: { order: 'nope' } }, 409),
        new Response('not json', { status: 409 }),
      );

      expect(await api.saveOrder(order.id, { ...save, version })).toEqual({
        kind: 'conflict',
        current: orderDoc,
      });
      for (const step of ['confirmOrder', 'sendOrder'] as const) {
        await expect(api[step](order.id, send)).rejects.toMatchObject({ status: 409 });
      }
    });

    it('own-statuses#8: moves a delivery to another status with a POST to its own route', async () => {
      const { calls, api } = fake(json(cancelled));

      expect(await api.moveDeliveryStatus(request.id, { version, status: 'left' })).toEqual({
        kind: 'done',
        doc: cancelled,
      });
      expect([calls[0]?.init.method, calls[0]?.path]).toEqual([
        'POST',
        `/api/deliveries/${request.id}/status`,
      ]);
    });

    it('failed-back: says a delivery could not be made with a POST to its own route and the reason', async () => {
      const { calls, api } = fake(json(cancelled));

      expect(await api.failDelivery(request.id, { version, reason: 'Khách vắng' })).toEqual({
        kind: 'done',
        doc: cancelled,
      });
      expect([calls[0]?.init.method, calls[0]?.path]).toEqual([
        'POST',
        `/api/deliveries/${request.id}/fail`,
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ version, reason: 'Khách vắng' });
    });

    it('reads a day’s copy at the version held and cancels a request over the version read (a 409 being a conflict)', async () => {
      const whole = { version, data: { records: [requestDoc] } };
      const { calls, api } = fake(
        json({ moved: { [`deliveries/${request.day}`]: whole }, left: [], failed: [], user }),
        json({ moved: {}, left: [], failed: [], user }),
        json({ moved: {}, left: [], failed: [], user }),
        json(cancelled),
        json({ error: 'moved', current: requestDoc }, 409),
        json({}, 500),
      );

      expect(await api.deliveriesCopy(request.day, '')).toEqual({
        changed: true,
        version,
        data: { records: [requestDoc] },
      });
      expect(await api.deliveriesCopy(request.day, version)).toEqual({
        changed: false,
        version,
      });
      expect(await api.closedDaysCopy(request.day, version)).toEqual({ changed: false, version });
      expect(await api.cancelDelivery(request.id, { version })).toEqual({
        kind: 'done',
        doc: cancelled,
      });
      expect(await api.cancelDelivery(request.id, { version })).toEqual({
        kind: 'conflict',
        current: requestDoc,
      });
      await expect(api.cancelDelivery(request.id, { version })).rejects.toMatchObject({
        status: 500,
      });
      expect(calls.slice(0, 4).map((call) => [call.init.method, call.path])).toEqual([
        ['POST', '/api/copies'],
        ['POST', '/api/copies'],
        ['POST', '/api/copies'],
        ['POST', `/api/deliveries/${request.id}/cancel`],
      ]);
    });

    it('moves a waiting request’s day over the version read (a 409 being a conflict, any other refusal an error)', async () => {
      const { calls, api } = fake(
        json(cancelled),
        json({ error: 'moved', current: requestDoc }, 409),
        json({ details: 'day-closed' }, 400),
      );

      expect(await api.moveDelivery(request.id, { version, day: request.day })).toEqual({
        kind: 'done',
        doc: cancelled,
      });
      expect(await api.moveDelivery(request.id, { version, day: request.day })).toEqual({
        kind: 'conflict',
        current: requestDoc,
      });
      await expect(
        api.moveDelivery(request.id, { version, day: request.day }),
      ).rejects.toMatchObject({ status: 400, detail: 'day-closed' });
      expect(calls[0]).toMatchObject({ path: `/api/deliveries/${request.id}/day` });
      expect(calls[0].init.method).toBe('POST');
      expect(calls[0]?.init.body).toBe(JSON.stringify({ version, day: request.day }));
    });

    it('changes the driver of one note and of a day with a POST to each route, a refusal of the day being an error', async () => {
      const { calls, api } = fake(
        json(cancelled),
        json({ moved: [request.id] }),
        json({ details: 'day-closed' }, 400),
      );
      const day = { driver: request.driver.id, to: demoId(1), notes: [request.id] };

      expect(await api.changeDriver(request.id, { version, driverId: demoId(1) })).toEqual({
        kind: 'done',
        doc: cancelled,
      });
      expect(await api.changeDayDriver(request.day, day)).toEqual({ moved: [request.id] });
      await expect(api.changeDayDriver(request.day, day)).rejects.toMatchObject({
        status: 400,
        detail: 'day-closed',
      });
      expect(calls.slice(0, 2).map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/deliveries/${request.id}/driver`],
        ['POST', `/api/rounds/${request.day}/driver`],
      ]);
    });

    it('pins a waiting request over the version read, a 409 being a conflict', async () => {
      const { calls, api } = fake(
        json(cancelled),
        json({ error: 'moved', current: requestDoc }, 409),
      );
      const pin = { version, point: { lat: 10.86, lng: 106.63 } };

      expect(await api.setPoint(request.id, pin)).toEqual({ kind: 'done', doc: cancelled });
      expect(await api.setPoint(request.id, pin)).toEqual({
        kind: 'conflict',
        current: requestDoc,
      });
      expect(calls[0]).toMatchObject({ path: `/api/deliveries/${request.id}/point` });
      expect(calls[0].init.method).toBe('POST');
      expect(calls[0]?.init.body).toBe(JSON.stringify(pin));
    });

    it('writes a day’s order, a 409 being a conflict', async () => {
      const { calls, api } = fake(
        json({}),
        json({ error: 'moved' }, 409),
        json({ error: 'forbidden' }, 403),
      );
      const hand = { driver: request.driver.id, stops: [request.id], seen: null };

      expect(await api.orderRound(request.day, hand)).toEqual({ kind: 'done' });
      expect(await api.orderRound(request.day, hand)).toEqual({ kind: 'conflict' });
      await expect(api.orderRound(request.day, hand)).rejects.toMatchObject({ status: 403 });
      expect(calls[0]).toMatchObject({ path: `/api/rounds/${request.day}/order` });
      expect(calls[0].init.method).toBe('POST');
      expect(calls[0]?.init.body).toBe(JSON.stringify(hand));
    });

    it('changes a waiting request’s memo for its driver over the version read, a 409 being a conflict', async () => {
      const { calls, api } = fake(
        json(cancelled),
        json({ error: 'moved', current: requestDoc }, 409),
      );
      const ask = { version, driverNote: 'Đi cổng sau' };

      expect(await api.setDriverNote(request.id, ask)).toEqual({ kind: 'done', doc: cancelled });
      expect(await api.setDriverNote(request.id, ask)).toEqual({
        kind: 'conflict',
        current: requestDoc,
      });
      expect(calls[0]).toMatchObject({ path: `/api/deliveries/${request.id}/driver-note` });
      expect(calls[0].init.method).toBe('POST');
      expect(calls[0]?.init.body).toBe(JSON.stringify(ask));
    });

    it('closes a driver’s day with the requests the page showed and the cash (a 409 being a day that moved, any other refusal an error), and reads nothing that is not a closed day', async () => {
      const closed = { ...DEMO_RECONCILIATIONS[0], schemaVersion: newestOf(CLOSED_DAY_KIND) };
      const ask = { delivered: [request.id], waiting: [], handedIn: closed.handedIn };
      const { calls, api } = fake(
        json(closed),
        json({ error: 'moved' }, 409),
        json({}, 503),
        json({ nope: true }),
        json({ ...closed, later: { field: 1 } }),
      );

      expect(await api.closeDay(closed.day, closed.driver.id, ask)).toEqual({
        kind: 'closed',
        reconciliation: closed,
      });
      expect(await api.closeDay(closed.day, closed.driver.id, ask)).toEqual({ kind: 'moved' });
      await expect(api.closeDay(closed.day, closed.driver.id, ask)).rejects.toMatchObject({
        status: 503,
      });
      await expect(api.closeDay(closed.day, closed.driver.id, ask)).rejects.toMatchObject({
        status: null,
      });
      // a closed day of a newer form, a field more, is read as it is
      expect(await api.closeDay(closed.day, closed.driver.id, ask)).toEqual({
        kind: 'closed',
        reconciliation: { ...closed, later: { field: 1 } },
      });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/reconciliations/${closed.day}/${closed.driver.id}/close`],
        ['POST', `/api/reconciliations/${closed.day}/${closed.driver.id}/close`],
        ['POST', `/api/reconciliations/${closed.day}/${closed.driver.id}/close`],
        ['POST', `/api/reconciliations/${closed.day}/${closed.driver.id}/close`],
        ['POST', `/api/reconciliations/${closed.day}/${closed.driver.id}/close`],
      ]);
      expect(JSON.parse(calls[0]?.init.body as string)).toEqual(ask);
    });

    it('keeps the mark of a close the server refused, so the page can tell a company that stopped reconciling', async () => {
      const { api } = fake(json({ error: 'Bad request', details: 'reconcile-off' }, 400));
      await expect(
        api.closeDay(request.day, request.driver.id, { delivered: [], waiting: [] }),
      ).rejects.toMatchObject({ status: 400, detail: 'reconcile-off' });
    });

    it('delivers a request over the version read once its photo was sent (a 409 being a conflict, with the request as it is now; one that holds none is an error) and reads its photo’s address', async () => {
      const url = 'https://photos.example/a?sig=1';
      const { calls, api } = fake(
        json(cancelled),
        json({ error: 'moved', current: requestDoc }, 409),
        json({ error: 'moved' }, 409),
        json({}, 403),
        json({ photos: [{ url }] }),
        json({ photos: [{ url, taken: { by: 'Minh', at: 1_766_100_000_000 } }, { url }] }),
        json({}, 404),
      );

      expect(await api.deliver(request.id, { version })).toEqual({
        kind: 'done',
        doc: cancelled,
      });
      expect(await api.deliver(request.id, { version })).toEqual({
        kind: 'conflict',
        current: requestDoc,
      });
      await expect(api.deliver(request.id, { version })).rejects.toMatchObject({
        status: 409,
      });
      await expect(api.deliver(request.id, { version })).rejects.toMatchObject({
        status: 403,
      });
      expect(await api.getDeliveryPhoto(request.id)).toEqual({ photos: [{ url }] });
      expect(await api.getDeliveryPhoto(request.id)).toEqual({
        photos: [{ url, taken: { by: 'Minh', at: 1_766_100_000_000, source: 'file' } }, { url }],
      });
      await expect(api.getDeliveryPhoto(request.id)).rejects.toMatchObject({
        status: 404,
      });
      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/deliveries/${request.id}/deliver`],
        ['POST', `/api/deliveries/${request.id}/deliver`],
        ['POST', `/api/deliveries/${request.id}/deliver`],
        ['POST', `/api/deliveries/${request.id}/deliver`],
        ['GET', `/api/deliveries/${request.id}/photo`],
        ['GET', `/api/deliveries/${request.id}/photo`],
        ['GET', `/api/deliveries/${request.id}/photo`],
      ]);
      expect(calls[0]?.init.body).toBe(JSON.stringify({ version }));
    });

    it('reads how a photo was made, and sends the shot’s place with the ask for its address', async () => {
      const url = 'https://photos.example/a?sig=1';
      const { calls, api } = fake(
        json({ photos: [{ url, taken: { by: 'Minh', at: 5, source: 'camera' } }] }),
        json({ url }),
      );
      const ask = {
        id: '01JFQ0000000000000000000A1',
        type: 'image/jpeg' as const,
        bytes: 9,
        takenAt: 5,
        source: 'camera' as const,
        place: { lat: 10.7769, lng: 106.7009, accuracy: 18.5, at: 5 },
      };

      expect((await api.getDeliveryPhoto(request.id)).photos[0].taken?.source).toBe('camera');
      expect(await api.askPhotoAddress(request.id, ask)).toEqual({ kind: 'address', url });
      expect(JSON.parse(calls[1]?.init.body as string)).toEqual(ask);
    });

    it('keeps the mark of a refusal to deliver, to cancel and to move a request, so a page can say that the day is closed', async () => {
      const { api } = fake(
        json({ details: 'day-closed' }, 400),
        json({ details: 'day-closed' }, 400),
        json({}, 400),
      );

      await expect(api.deliver(request.id, { version })).rejects.toMatchObject({
        status: 400,
        detail: 'day-closed',
      });
      await expect(api.cancelDelivery(request.id, { version })).rejects.toMatchObject({
        status: 400,
        detail: 'day-closed',
      });
      await expect(api.deliver(request.id, { version })).rejects.toMatchObject({
        status: 400,
        detail: null,
      });
    });

    it('says an asked photo arrived, a refusal being an error', async () => {
      const { calls, api } = fake(json({}), json({}, 403));
      await api.photoSent(request.id, { id: tag });
      await expect(api.photoSent(request.id, { id: tag })).rejects.toMatchObject({ status: 403 });
      expect([calls[0].init.method, calls[0].path]).toEqual([
        'POST',
        `/api/deliveries/${request.id}/photo-sent`,
      ]);
    });

    it('asks where a delivery’s photo may be sent (a 409 being a conflict, a refusal an error) and sends the picture to that address in one try of 20 seconds, with its type and no handle', async () => {
      const photo = DEMO_WALK_PROOF;
      // the phone's time for the picture rides in the ask
      const ask = { ...photoAddressRequestOf(photo), takenAt: 1_766_100_000_000 };
      const url = 'https://photos.example/a?sig=1';
      const timeout = vi.spyOn(AbortSignal, 'timeout');
      const { calls, api } = fake(
        json({ url }),
        json({ error: 'moved', current: requestDoc }, 409),
        json({ error: 'moved' }, 409),
        json({}, 403),
        new Response(null, { status: 200 }),
        new Response(null, { status: 403 }),
        new Error('no answer'),
      );

      expect(await api.askPhotoAddress(request.id, ask)).toEqual({
        kind: 'address',
        url,
      });
      expect(await api.askPhotoAddress(request.id, ask)).toEqual({
        kind: 'conflict',
        current: requestDoc,
      });
      await expect(api.askPhotoAddress(request.id, ask)).rejects.toMatchObject({
        status: 409,
      });
      await expect(api.askPhotoAddress(request.id, ask)).rejects.toMatchObject({
        status: 403,
      });
      await api.putPhoto(url, photo);
      await expect(api.putPhoto(url, photo)).rejects.toMatchObject({ status: 403 });
      await expect(api.putPhoto(url, photo)).rejects.toMatchObject({ status: null });

      expect(calls.map((call) => [call.init.method, call.path])).toEqual([
        ['POST', `/api/deliveries/${request.id}/photo-address`],
        ['POST', `/api/deliveries/${request.id}/photo-address`],
        ['POST', `/api/deliveries/${request.id}/photo-address`],
        ['POST', `/api/deliveries/${request.id}/photo-address`],
        ['PUT', url],
        ['PUT', url],
        ['PUT', url],
      ]);
      expect(calls[0]?.init.body).toBe(JSON.stringify(ask));
      expect(calls[4]?.init.headers).toEqual({ 'content-type': 'image/jpeg' });
      expect((calls[4]?.init.body as Uint8Array).length).toBe(ask.bytes);
      expect(timeout).toHaveBeenCalledWith(20_000);
      timeout.mockRestore();
    });

    it('says a picture is gone on a 404 alone, asked by a plain GET with no handle', async () => {
      const url = 'https://photos.example/a?sig=1';
      const { calls, api } = fake(
        new Response(null, { status: 404 }),
        new Response('x', { status: 200 }),
        new Response(null, { status: 403 }),
        new Response(null, { status: 500 }),
        new Error('offline'),
      );

      // the last call finds no answer at all: no network, or a store that lets the page read nothing
      for (const gone of [true, false, false, false, false]) {
        await expect(api.pictureIsGone(url)).resolves.toBe(gone);
      }
      expect(calls[0]?.path).toBe(url);
      expect(calls[0]?.init.method).toBeUndefined();
      expect(calls[0]?.init.headers).toBeUndefined();
    });

    it('gives a larger picture longer to reach its address, by its size', async () => {
      const timeout = vi.spyOn(AbortSignal, 'timeout');
      const { api } = fake(new Response(null, { status: 200 }));

      // 600,000 bytes: four of base64 for three
      await api.putPhoto(
        'https://photos.example/a',
        `data:image/jpeg;base64,${'A'.repeat(800_000)}`,
      );

      expect(timeout).toHaveBeenCalledWith(60_000);
      timeout.mockRestore();
    });

    it('asks where an order’s photo may be sent (a 409 saying it arrived), says it arrived, and reads the addresses of an order’s and a note’s', async () => {
      const url = 'https://photos.example/a?sig=1';
      const ask = { id: tag, type: 'image/jpeg' as const, bytes: 3 };
      const photos = [{ id: tag, url }];
      const { calls, api } = fake(
        json({ url }),
        json({ error: 'conflict' }, 409),
        json({}, 403),
        json({}),
        json({}, 404),
        json({ photos }),
        json({}, 403),
        json({ photos }),
        json({}, 403),
      );

      expect(await api.askOrderPhotoAddress('o', ask)).toEqual({ kind: 'address', url });
      expect(await api.askOrderPhotoAddress('o', ask)).toEqual({ kind: 'arrived' });
      await expect(api.askOrderPhotoAddress('o', ask)).rejects.toMatchObject({ status: 403 });
      await api.orderPhotoSent('o', { id: tag });
      await expect(api.orderPhotoSent('o', { id: tag })).rejects.toMatchObject({ status: 404 });
      expect(await api.getOrderPhotos('o')).toEqual({ photos });
      await expect(api.getOrderPhotos('o')).rejects.toMatchObject({ status: 403 });
      expect(await api.getNotePhotos('n')).toEqual({ photos });
      await expect(api.getNotePhotos('n')).rejects.toMatchObject({ status: 403 });
      expect(calls.map((call) => call.path)).toContain('/api/deliveries/n/message-photos');
      expect(calls[0]?.init.body).toBe(JSON.stringify(ask));
    });
  });
});

describe('the API client’s passkey calls', () => {
  it('The sign-in asks for options and sends the device’s answer with the token, with no client code, and returns the session with the operator’s id', async () => {
    const { calls, api } = fake(json({ options, token: 't.s' }), json(session));

    expect(await api.operatorPasskeyOptions()).toEqual({ options, token: 't.s' });
    expect(await api.operatorPasskeySignIn({ token: 't.s', response: credential })).toEqual(
      session,
    );

    expect(calls.map((call) => [call.init.method, call.path])).toEqual([
      ['POST', '/api/operator/passkey/options'],
      ['POST', '/api/operator/passkey/sign-in'],
    ]);
    expect(calls[0]?.init.body).toBeNull();
    expect(JSON.parse(calls[1]?.init.body as string)).toEqual({
      token: 't.s',
      response: credential,
    });
    for (const call of calls) expect(headersOf(call).has('x-client-code')).toBe(false);
  });

  it('A join opens a link by its token in the body, never the path or query, then sends the passkey made', async () => {
    const { calls, api } = fake(
      json({ options, token: 't.s', name: 'Lan Anh', madeBy: null }),
      json(session),
    );

    expect(await api.operatorJoinOptions(link)).toMatchObject({ name: 'Lan Anh', madeBy: null });
    await api.operatorJoin({ link, token: 't.s', response: credential });

    expect(calls.map((call) => call.path)).toEqual([
      '/api/operator/join/options',
      '/api/operator/join',
    ]);
    expect(calls.map((call) => call.path.includes(link))).toEqual([false, false]);
    expect(calls[0]?.init.body).toBe(JSON.stringify({ link }));
    expect(JSON.parse(calls[1]?.init.body as string)).toMatchObject({ link, token: 't.s' });
  });

  it('The operator’s own passkeys are listed, added with a token and removed by id, each with the operator’s handle', async () => {
    const list = {
      passkeys: [{ id: 'a', name: null, addedAt: 1, lastUsedAt: null, current: false }],
    };
    const { calls, api } = fake(
      json(list),
      json({ options, token: 't.s' }),
      json({ options, token: 'c.s' }),
      json(list, 201),
      json(list),
      json({ passkeys: [{ ...list.passkeys[0], name: 'Work laptop' }] }),
      json({ options, token: 'c.s' }),
    );

    expect(await api.operatorPasskeys()).toEqual(list.passkeys);
    expect(await api.operatorPasskeyAddOptions()).toEqual({ options, token: 't.s' });
    expect(await api.operatorPasskeyConfirmOptions('add')).toEqual({ options, token: 'c.s' });
    expect(await api.operatorPasskeyAdd({ token: 't.s', response: credential, confirm })).toEqual(
      list.passkeys,
    );
    expect(await api.operatorPasskeyRemove('a b', confirm)).toEqual({
      kind: 'removed',
      passkeys: list.passkeys,
    });

    expect(await api.operatorPasskeyRename('a b', 'Work laptop')).toEqual([
      { ...list.passkeys[0], name: 'Work laptop' },
    ]);

    expect(calls.map((call) => [call.init.method, call.path])).toEqual([
      ['GET', '/api/operator/passkeys'],
      ['POST', '/api/operator/passkeys/options'],
      ['POST', '/api/operator/passkeys/confirm-options'],
      ['POST', '/api/operator/passkeys'],
      ['DELETE', '/api/operator/passkeys/a%20b'],
      ['PUT', '/api/operator/passkeys/a%20b'],
    ]);
    expect(JSON.parse(calls[5]?.init.body as string)).toEqual({ name: 'Work laptop' });
    expect(JSON.parse(calls[2]?.init.body as string)).toEqual({ act: 'add' });
    await api.operatorPasskeyConfirmOptions('delete-client', 'hoa-sen');
    expect(JSON.parse(calls[6]?.init.body as string)).toEqual({
      act: 'delete-client',
      on: 'hoa-sen',
    });
    expect(JSON.parse(calls[3]?.init.body as string)).toMatchObject({ confirm });
    expect(JSON.parse(calls[4]?.init.body as string)).toEqual({ confirm });
    for (const call of calls) {
      expect(headersOf(call).get('x-auth-id')).toBe('device-0001.operator');
      expect(headersOf(call).has('x-client-code')).toBe(false);
    }
  });

  it('Removing the last passkey is a result, not an error; any other refusal, or a wrong shape, is an error', async () => {
    const { api } = fake(
      json({ error: 'last' }, 409),
      json({}, 401),
      json({ passkeys: 1 }),
      json({}, 503),
      json({ options: {}, token: 't' }),
      json({}, 404),
      json({}, 503),
      json({}, 401),
      json({}, 503),
      json({}, 503),
      json({}, 401),
      json({}, 404),
    );

    expect(await api.operatorPasskeyRemove('a', confirm)).toEqual({ kind: 'last' });
    await expect(api.operatorPasskeyRemove('a', confirm)).rejects.toMatchObject({ status: 401 });
    await expect(api.operatorPasskeys()).rejects.toMatchObject({ status: null });
    await expect(
      api.operatorPasskeyAdd({ token: 't', response: credential, confirm }),
    ).rejects.toMatchObject({ status: 503 });
    await expect(api.operatorPasskeyOptions()).rejects.toMatchObject({ status: null });
    await expect(api.operatorJoinOptions(link)).rejects.toMatchObject({ status: 404 });
    await expect(api.operatorPasskeyAddOptions()).rejects.toMatchObject({ status: 503 });
    await expect(
      api.operatorJoin({ link, token: 't', response: credential }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(api.operatorPasskeyOptions()).rejects.toMatchObject({ status: 503 });
    await expect(api.operatorPasskeys()).rejects.toMatchObject({ status: 503 });
    await expect(api.operatorPasskeyConfirmOptions('add')).rejects.toMatchObject({ status: 401 });
    await expect(api.operatorPasskeyRename('a', 'x')).rejects.toMatchObject({ status: 404 });
  });

  it('C: A services check is a read marked as no use of the sign-in, with the operator’s handle and no client code; the BFF’s round trip and the moment are timed by the page’s clock, and c-storage’s time is the BFF’s own', async () => {
    const reply = { build: '4e1a9c7', storage: { build: '4e1a9c7', ms: 7 } };
    const clock = [1_000, 1_042];
    const { calls, api } = fakeAt(() => clock.shift()!, json(reply));

    expect(await api.operatorServices()).toEqual({ ...reply, bffMs: 42, checkedAt: 1_042 });
    expect(calls[0]?.path).toBe('/api/operator/services?renew=0');
    expect(calls[0]?.init.method).toBe('GET');
    expect(headersOf(calls[0]).get('x-auth-id')).toBe('device-0001.operator');
    expect(headersOf(calls[0]).has('x-client-code')).toBe(false);
  });

  it('C: A services check uses the real clock when none is given', async () => {
    const { api } = fake(json({ build: 'b', storage: { build: 'b', ms: 1 } }));
    const before = Date.now();

    const check = await api.operatorServices();

    expect(check.checkedAt).toBeGreaterThanOrEqual(before);
    expect(check.bffMs).toBeGreaterThanOrEqual(0);
  });

  it('C: A failure is the BFF’s only in the BFF’s own error shape: a 503 of that shape is c-storage silent; the edge’s own error, a failed request or a reply of the wrong shape is the BFF silent', async () => {
    const { api } = fake(
      json({ error: 'Service unavailable' }, 503),
      new Response('<html>Bad gateway</html>', { status: 503 }),
      json({ message: 'Service Unavailable' }, 503),
      new Error('offline'),
      json({ build: 'x' }),
      json({ error: 'Unauthorized' }, 401),
    );
    const failure = async () => await api.operatorServices().catch((error: unknown) => error);

    const storage = await failure();
    expect(storage).toMatchObject({ status: 503, bff: true });
    expect(hopOf(storage)).toBe('storage');
    for (const [name, error] of [
      ['edge html', await failure()],
      ['edge json', await failure()],
      ['no request', await failure()],
      ['wrong shape', await failure()],
    ] as const) {
      expect(hopOf(error), name).toBe('bff');
    }
    const signedOut = await failure();
    expect(signedOut).toMatchObject({ status: 401, bff: true });
    expect(hopOf(signedOut)).toBe('bff');
    expect(hopOf(new Error('not an ApiError'))).toBe('bff');
  });

  it('C: The calls a console meets before it is signed in keep whether the BFF answered, so a failure names its hop', async () => {
    const { api } = fake(
      json({ error: 'Service unavailable' }, 503),
      json({ error: 'Service unavailable' }, 503),
      new Response('Bad gateway', { status: 502 }),
    );

    await expect(api.operatorPasskeyOptions()).rejects.toMatchObject({ status: 503, bff: true });
    await expect(api.operatorMe()).rejects.toMatchObject({ status: 503, bff: true });
    await expect(
      api.operatorPasskeySignIn({ token: 't.s', response: credential }),
    ).rejects.toMatchObject({ status: 502, bff: false });
  });
});

describe('the API client’s time limit', () => {
  /** A fetch that never answers, and ends only when its call's signal is aborted. */
  const hanging = () => {
    const call: typeof fetch = (_path, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    return createApi({
      deviceId: () => 'device-0001',
      clientCode: () => 'minh-phat',
      authId: () => 'device-0001.secret',
      operatorAuthId: () => 'device-0001.operator',
      fetch: call,
    });
  };
  /** `AbortSignal.timeout` made one the test ends itself, with the limits asked for noted. */
  const limits = () => {
    const ask: number[] = [];
    const clock = new AbortController();
    const spy = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      ask.push(ms);
      return clock.signal;
    });
    return { ask, end: () => clock.abort(), restore: () => spy.mockRestore() };
  };

  it('a call that never answers ends as no answer once its limit passes, and sign-out is one of them', async () => {
    const { ask, end, restore } = limits();
    const api = hanging();
    const read = api.me();
    const out = api.signOut();
    const settled = vi.fn();
    void read.catch(settled);
    void out.catch(settled);
    await Promise.resolve();
    expect(settled).not.toHaveBeenCalled();

    end();

    await expect(read).rejects.toMatchObject({ status: null });
    await expect(out).rejects.toMatchObject({ status: null });
    expect(ask).toEqual([CALL_WAIT_MS, CALL_WAIT_MS]);
    restore();
  });

  it('A client’s staff setup is read with its counts and saved over the version read at the client’s route; a 409 is a conflict, and a failure throws its status', async () => {
    const setup = { departments: [], positions: [], extra: {} };
    const read = {
      setup,
      version: 's1',
      stepsSet: true,
      people: { departments: { d1: 2 }, positions: {} },
    };
    const { calls, api } = fake(
      json(read),
      json({}, 404),
      json(read),
      json({ error: 'Conflict', current: { setup, version: 's2' } }, 409),
      json({}, 400),
    );

    expect(await api.getClientStaffSetup('binh-an')).toEqual(read);
    await expect(api.getClientStaffSetup('nobody')).rejects.toMatchObject({ status: 404 });
    expect(await api.setClientStaffSetup('binh-an', setup, 's1')).toEqual({
      kind: 'saved',
      doc: read,
    });
    expect(await api.setClientStaffSetup('binh-an', setup, 's0')).toEqual({ kind: 'conflict' });
    await expect(api.setClientStaffSetup('binh-an', setup, 's1')).rejects.toMatchObject({
      status: 400,
    });
    expect(calls[0]?.path).toBe('/api/operator/clients/binh-an/staff-setup');
    expect(calls[2]?.init.method).toBe('PUT');
    expect(JSON.parse(calls[2]?.init.body as string)).toEqual({ setup, version: 's1' });
    expect(headersOf(calls[2]).has('x-client-code')).toBe(false);
    expect(headersOf(calls[2]).get('x-auth-id')).toBe('device-0001.operator');
  });

  it('gives an import and a picture sent up the same one limit as any call', async () => {
    const { ask, end, restore } = limits();
    const api = hanging();
    const calls = [
      api.importEmployees([]),
      api.importCustomers([]),
      api.importProducts([]),
      api.savePhoto('e1', {} as never),
      api.savePicture('logo', null, null),
      api.setClientPicture('binh-an', 'logo', null, null),
    ].map((one) => one.catch((error: unknown) => error));

    end();

    expect((await Promise.all(calls)).every((one) => one instanceof ApiError)).toBe(true);
    expect(ask).toEqual(Array(6).fill(CALL_WAIT_MS));
    restore();
  });
});
