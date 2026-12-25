import {
  type ActivityEntry,
  clientPressesRoute,
  COPIES_ROUTE,
  copyRoute,
  type Presses,
  pressesDocSchema,
  ROUTES,
  STARTING_SHOWN,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId, newVersion } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { logTo, ordersTenant } from '../../tests/orders';
import { partOf, putPart } from '../../tests/settings';
import { withAuth } from '../../tests/tenant';
import { DEMO_WAREHOUSE_LINE } from '@credo/shared/demo';
import { flowOfLine } from '@credo/shared';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const ROUTE = ROUTES.flowPresses;
const [KHO, TU, LAN] = [newId(), newId(), newId()];
const list = (people: string[] = [], without: string[] = []) => ({
  departments: [KHO],
  people,
  without,
});

async function tenant(logged: ActivityEntry[] = []) {
  const w = await ordersTenant(cs, { activity: logTo(logged) });
  const save = (presses: unknown, version: string | null, call = w.t.rootCall) =>
    call.send('PUT', ROUTE, { presses, version });
  const read = async () => pressesDocSchema.parse((await w.t.rootCall.get(ROUTE)).json());
  /** The list-fields copy as a person is sent it, by each of its two roads. */
  const copies = async (call: typeof w.office.call) => {
    const one = (await call.get(copyRoute('list-fields'))).json<{ data: { presses?: Presses } }>();
    const asked = (
      await call.send('POST', COPIES_ROUTE, { held: { 'list-fields': newVersion() } })
    ).json<{ moved: { 'list-fields': { data: { presses?: Presses } } } }>();
    return [one.data, asked.moved['list-fields'].data];
  };
  return { w, save, read, copies };
}

describe('Who presses each step, saved and served', () => {
  it('reads none for a company that saved none, and its copy holds no list', async () => {
    const { w, read, copies } = await tenant();

    expect(await read()).toEqual({ presses: {}, version: null });
    for (const data of await copies(w.office.call)) expect(data).not.toHaveProperty('presses');
  });

  it('saves the lists over the version read, logs them before and after, and leaves the statuses alone', async () => {
    const logged: ActivityEntry[] = [];
    const { w, save, read } = await tenant(logged);
    const presses = { 'order/draft': list([TU]) };

    const reply = await save(presses, null);

    expect(reply.statusCode).toBe(200);
    const doc = pressesDocSchema.parse(reply.json());
    expect(doc.presses).toEqual(presses);
    expect(await read()).toEqual(doc);
    expect(await partOf(w.t.client, w.t.id, 'flow')).toBeUndefined();
    expect(logged.filter(({ action }) => action === 'flow.presses')).toMatchObject([
      { memo: { outcome: 'saved', before: {}, after: presses } },
    ]);
  });

  it('keeps nobody both named and left out: left out wins', async () => {
    const { save, read } = await tenant();

    expect((await save({ 'order/draft': list([TU, LAN], [TU]) }, null)).statusCode).toBe(200);

    expect((await read()).presses).toEqual({ 'order/draft': list([LAN], [TU]) });
  });

  it('answers 409 with the lists now to a save over an older version, writing nothing', async () => {
    const { save, read } = await tenant();
    const first = pressesDocSchema.parse((await save({ 'order/draft': list() }, null)).json());

    const late = await save({}, null);

    expect(late.statusCode).toBe(409);
    expect(late.json<{ current: unknown }>().current).toEqual(first);
    expect(await read()).toEqual(first);
  });

  it('refuses a step the company’s statuses do not hold, 400, but keeps one stored already', async () => {
    const { w, save, read } = await tenant();
    const unknown = await save({ 'order/prepared': list() }, null);
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json<{ details: string }>().details).toContain('order/prepared');
    expect((await save({ 'bill/draft': list() }, null)).statusCode).toBe(400);
    expect(await read()).toEqual({ presses: {}, version: null });

    await putPart(w.t.client, w.t.id, 'flow', flowOfLine(DEMO_WAREHOUSE_LINE));
    const held = pressesDocSchema.parse((await save({ 'order/prepared': list() }, null)).json());
    // the status taken off since: its stored list stays
    await putPart(w.t.client, w.t.id, 'flow', { kinds: {}, rules: [] });
    const kept = { ...held.presses, 'order/draft': list() };
    expect((await save(kept, held.version)).statusCode).toBe(200);
    expect((await read()).presses).toEqual(kept);
  });

  it('is the owner’s alone, and refused while the section is not shown', async () => {
    const { w, save } = await tenant();
    expect((await w.office.call.get(ROUTE)).statusCode).toBe(403);
    expect((await save({}, null, w.office.call)).statusCode).toBe(403);

    await putPart(w.t.client, w.t.id, 'settings-shown', { ...STARTING_SHOWN });
    expect((await w.t.rootCall.get(ROUTE)).statusCode).toBe(403);
    expect((await save({}, null)).statusCode).toBe(403);
    expect(await partOf(w.t.client, w.t.id, 'presses')).toBeUndefined();
  });

  it('answers 409 to a save that another’s landed under, between the read and the write', async () => {
    let racing = false;
    const w = await ordersTenant(cs, {
      wrap: (client) => ({
        ...client,
        async putRecord(key, data, ifTag) {
          if (racing && key.endsWith('.settings')) {
            racing = false;
            await putPart(client, key.split('.')[1], 'presses', { 'order/draft': list() });
          }
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });
    racing = true;

    const reply = await w.t.rootCall.send('PUT', ROUTE, { presses: {}, version: null });

    expect(reply.statusCode).toBe(409);
    expect(reply.json<{ current: { presses: Presses } }>().current.presses).toEqual({
      'order/draft': list(),
    });
  });

  it('sends a device, of those left out of a department, its own person alone, the owner’s all of them, by both roads of the copy', async () => {
    const { w, save, copies } = await tenant();
    const { id } = w.office.employee;
    await save({ 'order/draft': list([], [id, LAN]), 'order/cancelled': list([], [LAN]) }, null);

    for (const [call, own] of [
      [w.office.call, [id]],
      [w.viewer.call, []],
      [w.t.rootCall, [id, LAN]],
    ] as const) {
      for (const data of await copies(call)) {
        expect(data.presses!['order/draft'].without).toEqual(own);
        expect(data.presses!['order/cancelled'].without).toEqual(
          call === w.t.rootCall ? [LAN] : [],
        );
        expect(data.presses!['order/draft'].departments).toEqual([KHO]);
      }
    }
  });

  it('sends no list once the last one is saved away', async () => {
    const { w, save, copies } = await tenant();
    const first = pressesDocSchema.parse((await save({ 'order/draft': list() }, null)).json());
    await save({}, first.version);

    for (const data of await copies(w.office.call)) expect(data).not.toHaveProperty('presses');
  });
});

describe('The operator’s lists of who presses each step', () => {
  async function operator() {
    const logged: ActivityEntry[] = [];
    const held = await tenant(logged);
    const { w } = held;
    const op = await joinedOperator({ ...w.t, app: w.t.app.app });
    const call = (
      method: 'GET' | 'PUT',
      payload?: object,
      headers: Record<string, string> = withAuth(op.authId),
    ) => w.t.app.app.inject({ method, url: clientPressesRoute(w.t.code), headers, payload });
    const entries = () => logged.filter(({ action }) => action === 'client.presses');
    return { ...held, call, entries };
  }
  const units = (departments: string[] = [KHO]) => ({ departments });
  const counted = (people: number, without: number) => ({ departments: [KHO], people, without });

  it('answers and logs departments and counts, never a person’s id, a 409 too', async () => {
    const { save, call, entries } = await operator();
    await save({ 'order/draft': list([TU], [LAN]) }, null);

    const read = await call('GET');
    const { version } = read.json<{ version: string }>();
    const late = await call('PUT', { presses: {}, version: null });
    const saved = await call('PUT', { presses: { 'order/draft': units() }, version });

    expect(read.json<{ presses: unknown }>().presses).toEqual({ 'order/draft': counted(1, 1) });
    expect(late.statusCode).toBe(409);
    expect(late.json<{ current: unknown }>().current).toEqual(read.json());
    expect(saved.statusCode).toBe(200);
    for (const text of [read.body, late.body, saved.body, JSON.stringify(entries())]) {
      expect(text).not.toContain(TU);
      expect(text).not.toContain(LAN);
    }
    expect(entries()).toMatchObject([
      { memo: { outcome: 'refused' } },
      { memo: { outcome: 'saved', after: { 'order/draft': counted(1, 1) } } },
    ]);
  });

  it('saves departments over the version, keeping each step’s people, and takes a step off', async () => {
    const { save, read, call } = await operator();
    expect((await call('GET')).json()).toEqual({ presses: {}, version: null });
    await save({ 'order/draft': list([TU], [LAN]), 'order/cancelled': list([TU]) }, null);
    const { version } = await read();
    const other = newId();

    const saved = await call('PUT', {
      presses: { 'order/draft': units([other]), 'order/fulfilled': units() },
      version,
    });

    expect(saved.statusCode).toBe(200);
    expect((await read()).presses).toEqual({
      'order/draft': { departments: [other], people: [TU], without: [LAN] },
      'order/fulfilled': list(),
    });
  });

  it('keeps whoever the owner left out while the operator’s sheet was open', async () => {
    const { save, read, call } = await operator();
    await save({ 'order/draft': list() }, null);
    const opened = (await call('GET')).json<{ version: string }>();
    await save({ 'order/draft': list([], [TU]) }, opened.version);
    const mine = { 'order/draft': units() };

    const late = await call('PUT', { presses: mine, version: opened.version });
    expect(late.statusCode).toBe(409);
    const { current } = late.json<{ current: { version: string } }>();
    expect((await call('PUT', { presses: mine, version: current.version })).statusCode).toBe(200);

    expect((await read()).presses).toEqual({ 'order/draft': list([], [TU]) });
  });

  it('refuses a person sent, a step the company does not hold, and nobody signed in', async () => {
    const { read, call, entries } = await operator();

    for (const presses of [{ 'order/draft': list([TU]) }, { 'order/prepared': units() }]) {
      expect((await call('PUT', { presses, version: null })).statusCode).toBe(400);
    }
    expect((await call('GET', undefined, {})).statusCode).toBe(401);
    expect(await read()).toEqual({ presses: {}, version: null });
    expect(JSON.stringify(entries())).not.toContain(TU);
  });
});
