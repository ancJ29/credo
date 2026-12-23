import {
  type CStorageClient,
  clientSettingsShownReplySchema,
  configDocSchema,
  recordKeys,
  ULID,
} from '@credo/shared';
import { partOf, putPart } from '../../tests/settings';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newVersion } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { staffTenant } from '../../tests/staff';
import { withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Options = Parameters<typeof staffTenant>[1];

/** A company with its root signed in, an operator signed in, and the calls to the groups shown. */
async function setup(options: Options = {}) {
  const t = await staffTenant(cs, options);
  // The operator's routes carry no client's code: the app itself, not the scoped one.
  const op = await joinedOperator({ ...t, app: t.app.app });
  const route = (code = t.code) => `/api/operator/clients/${code}/settings-shown`;
  const call = (
    method: 'GET' | 'PUT',
    { code = t.code, headers = withAuth(op.authId), payload }: Record<string, unknown> = {},
  ) =>
    t.app.app.inject({
      method,
      url: route(code as string),
      headers: headers as Record<string, string>,
      payload: payload as object,
    });
  const read = async () => clientSettingsShownReplySchema.parse((await call('GET')).json());
  const save = (shown: object, version: string | null) =>
    call('PUT', { payload: { shown, version } });
  const records = async () =>
    (await t.client.listRecords(`tenant.${t.id}.`)).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, route, call, read, save, records };
}

const CONFIG = {
  name: 'Công ty Đại Việt',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};

const ALL = {
  branding: true,
  languages: true,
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
const NO_STAFF = { ...ALL, staff: false };
const NONE = Object.fromEntries(Object.keys(ALL).map((group) => [group, false])) as typeof ALL;

describe('credo’s operator reads and saves the groups of its Settings a company is shown', () => {
  it('reads a company with no record as shown every group, with no tag', async () => {
    const t = await setup();
    expect(await t.read()).toEqual({ shown: ALL, version: null });
    expect(await partOf(t.client, t.id, 'settings-shown')).toBeUndefined();
  });

  it('saves the groups, reads them back with their tag, even with none shown, and a save over its own tag again', async () => {
    const t = await setup();

    const saved = await t.save(NO_STAFF, null);

    expect(saved.statusCode).toBe(200);
    const doc = clientSettingsShownReplySchema.parse(saved.json());
    expect(doc.shown).toEqual(NO_STAFF);
    expect(doc.version).toMatch(ULID);
    expect(await t.read()).toEqual(doc);

    const again = await t.save(NONE, doc.version);
    expect(again.statusCode).toBe(200);
    expect(clientSettingsShownReplySchema.parse(again.json()).shown).toEqual(NONE);
  });

  it('takes the ticks a body names and keeps the others as stored, or as read where none were stored', async () => {
    const t = await setup();
    // A page left open across a release names five of the nine: the four it never showed stay open.
    const first = await t.call('PUT', { payload: { shown: { staff: false }, version: null } });
    expect(first.statusCode).toBe(200);
    const doc = clientSettingsShownReplySchema.parse(first.json());
    expect(doc.shown).toEqual(NO_STAFF);
    const second = await t.call('PUT', {
      payload: { shown: { flow: false, prices: false }, version: doc.version },
    });
    expect(clientSettingsShownReplySchema.parse(second.json()).shown).toEqual({
      ...NO_STAFF,
      flow: false,
      prices: false,
    });
    expect((await partOf(t.client, t.id, 'settings-shown'))?.record).toEqual({
      ...NO_STAFF,
      flow: false,
      prices: false,
    });
  });

  it('answers 409 with the groups as they are now to a save over an old tag, or none where one is kept, and stores nothing', async () => {
    const t = await setup();
    const first = clientSettingsShownReplySchema.parse((await t.save(NO_STAFF, null)).json());
    const second = clientSettingsShownReplySchema.parse((await t.save(NONE, first.version)).json());
    const recordsBefore = await t.records();

    for (const version of [first.version, null]) {
      const stale = await t.save(ALL, version);
      expect(stale.statusCode).toBe(409);
      expect(stale.json<{ current: unknown }>().current).toEqual(second);
    }
    // a tag for a company that never saved one
    const fresh = await setup();
    const early = await fresh.save(NONE, newVersion());
    expect(early.statusCode).toBe(409);
    expect(early.json<{ current: unknown }>().current).toEqual({ shown: ALL, version: null });
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('answers 409 with the newer groups when the record moves between the read and the write', async () => {
    let moved = false;
    const t = await setup({
      wrap: (client: CStorageClient) => ({
        ...client,
        putRecord: async (key, data, tag) => {
          if (key.endsWith('.settings') && !moved) {
            moved = true;
            const held = await client.getRecord(key);
            const raced = { 'settings-shown': { v: newVersion(), record: NO_STAFF } };
            await client.putRecord(key, { ...(held?.data as object), ...raced }, held?.tag ?? null);
          }
          return await client.putRecord(key, data, tag);
        },
      }),
    });

    const answer = await t.save(NONE, null);

    expect(answer.statusCode).toBe(409);
    expect(answer.json<{ current: { shown: object } }>().current.shown).toEqual(NO_STAFF);
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code or body, a 404 for an unknown client', async () => {
    const t = await setup();
    const recordsBefore = await t.records();
    const asRoot = withAuth(t.root);

    for (const headers of [{}, withAuth('not-a-handle'), asRoot]) {
      expect((await t.call('GET', { headers })).statusCode).toBe(401);
      expect(
        (await t.call('PUT', { headers, payload: { shown: ALL, version: null } })).statusCode,
      ).toBe(401);
    }
    expect((await t.call('GET', { code: 'Not A Code' })).statusCode).toBe(400);
    expect((await t.call('GET', { code: 'nobody-here' })).statusCode).toBe(404);
    for (const payload of [
      { shown: { ...ALL, billing: true }, version: null },
      { shown: { branding: 'yes' }, version: null },
      { shown: ALL, version: 'v1' },
      { shown: ALL, version: '' },
      { shown: ALL },
      { version: null },
    ]) {
      const refused = await t.call('PUT', { payload });
      expect(refused.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('is a 409 while the company moves, before the body is read, and writes nothing', async () => {
    const t = await setup();
    const line = await t.client.getRecord(recordKeys.client(t.code));
    await t.client.putRecord(
      recordKeys.client(t.code),
      { ...(line?.data as object), move: { form: 'copying', to: 'zz', markedAt: 1 } },
      line?.tag ?? null,
    );
    const recordsBefore = await t.records();

    expect((await t.call('GET')).statusCode).toBe(409);
    expect((await t.save(ALL, null)).statusCode).toBe(409);
    expect((await t.call('PUT', { payload: { nonsense: true } })).statusCode).toBe(409);
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('logs each save with the groups before and after, and a refused one as refused with none', async () => {
    const { entries, client: activity } = recordingActivity();
    const t = await setup({ activity });
    entries.length = 0;

    const first = clientSettingsShownReplySchema.parse((await t.save(NO_STAFF, null)).json());
    await t.save(NONE, first.version);
    await t.save(ALL, newVersion());

    const saves = entries.filter((entry) => entry.action === 'client.settingsShown');
    expect(saves.map((entry) => entry.memo)).toMatchObject([
      { outcome: 'saved', before: ALL, after: NO_STAFF },
      { outcome: 'saved', before: NO_STAFF, after: NONE },
      { outcome: 'refused', before: null },
    ]);
    expect(saves[0]).toMatchObject({ clientId: t.id, targetId: t.id });
  });

  it('names the groups in the company’s own config once saved, and no groups before', async () => {
    const t = await setup();
    await putPart(t.client, t.id, 'config', CONFIG);
    const doc = async () =>
      configDocSchema.parse((await t.app.inject({ method: 'GET', url: '/api/config' })).json());
    const before = await doc();
    expect(before.shown).toBeUndefined();

    await t.save(NO_STAFF, null);

    const after = await doc();
    expect(after.shown).toEqual(NO_STAFF);
    expect(after.version).toBe(before.version);
  });
});

describe('A groups-shown record that does not parse is a fault', () => {
  it('answers 500, naming no key, to the operator and to the company’s config, and never reads it as shown', async () => {
    const t = await setup();
    await putPart(t.client, t.id, 'config', CONFIG);
    await putPart(t.client, t.id, 'settings-shown', { branding: 'yes' });

    for (const answer of [
      await t.call('GET'),
      await t.app.inject({ method: 'GET', url: '/api/config' }),
    ]) {
      expect(answer.statusCode).toBe(500);
      expect(answer.body).not.toContain('settings-shown');
    }
  });
});
