import {
  configDocSchema,
  recordKeys,
  ROOT_NAME,
  ROUTES,
  storedClientSchema,
  manifestOf,
  NO_SWITCHES,
  smallAddress,
  staffSwitchesReplySchema,
  type TenantConfig,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { startCStorage, type RunningCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { partOf, putPart } from '../../tests/settings';
import { staffTenant } from '../../tests/staff';
import { CODE, scoped, signIn, withAuth } from '../../tests/tenant';
import { startingConfig } from '../records/clients';
import type { PartName } from '../records/settings';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Options = Parameters<typeof staffTenant>[1];

/** A company with its settings stored, its root and an operator signed in. */
async function setup(options: Options = {}) {
  const t = await staffTenant(cs, options);
  await putPart(t.client, t.id, 'config', startingConfig('Acme'));
  const op = await joinedOperator({ ...t, app: t.app.app });
  const operatorPut = (route: string, payload: object) =>
    t.app.app.inject({
      method: 'PUT',
      url: `/api/operator/clients/${t.code}/${route}`,
      headers: withAuth(op.authId),
      payload,
    });
  const operatorGet = (route: string) =>
    t.app.app.inject({
      method: 'GET',
      url: `/api/operator/clients/${t.code}/${route}`,
      headers: withAuth(op.authId),
    });
  const config = async () => configDocSchema.parse((await t.rootCall.get('/api/config')).json());
  const saveConfig = (next: TenantConfig, version: string) =>
    t.rootCall.send('PUT', '/api/config', { config: next, version });
  return { ...t, op, operatorPut, operatorGet, config, saveConfig };
}

const PARTS: PartName[] = [
  'config',
  'settings-shown',
  'signin-methods',
  'staff-switches',
  'staff-setup',
  'first-setup',
];

describe('One settings record: a part saved by one person is never refused for another’s', () => {
  it('keeps both where the root saves her colour while the operator’s switch lands', async () => {
    let landing: (() => Promise<unknown>) | null = null;
    const t = await setup({
      wrap: (client) => ({
        ...client,
        putRecord: async (key, data, ifTag) => {
          if (landing && key.endsWith('.settings')) {
            const land = landing;
            landing = null;
            await land();
          }
          return await client.putRecord(key, data, ifTag);
        },
      }),
    });
    const read = await t.config();
    landing = async () =>
      (
        await t.operatorPut('staff-switches', {
          switches: { ...NO_SWITCHES, avatar: true },
          version: staffSwitchesReplySchema.parse((await t.operatorGet('staff-switches')).json())
            .version,
        })
      ).statusCode;

    const saved = await t.saveConfig({ ...read.config, colour: '#112233' }, read.version);

    expect(saved.statusCode).toBe(200);
    expect((await t.config()).config.colour).toBe('#112233');
    expect(
      staffSwitchesReplySchema.parse((await t.operatorGet('staff-switches')).json()).switches,
    ).toEqual({ ...NO_SWITCHES, avatar: true });
  });

  it('answers one 409 where one part is saved twice at once, and keeps the first', async () => {
    const t = await setup();
    const version = staffSwitchesReplySchema.parse(
      (await t.operatorGet('staff-switches')).json(),
    ).version;
    const save = (avatar: boolean, address: boolean) =>
      t.operatorPut('staff-switches', { switches: { ...NO_SWITCHES, avatar, address }, version });

    const answers = await Promise.all([save(true, false), save(false, true)]);

    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([200, 409]);
    const kept = (await partOf(t.client, t.id, 'staff-switches'))?.record;
    const winner = answers.findIndex((answer) => answer.statusCode === 200);
    expect(kept).toEqual({ ...NO_SWITCHES, avatar: winner === 0, address: winner === 1 });
  });

  it('leaves the operator’s three parts as they were at each save of the root’s', async () => {
    const t = await setup();
    await putPart(t.client, t.id, 'settings-shown', {
      branding: true,
      languages: true,
      staff: true,
    });
    const operators = async () =>
      Promise.all(
        (['signin-methods', 'staff-switches', 'settings-shown'] as const).map((name) =>
          partOf(t.client, t.id, name),
        ),
      );
    const before = await operators();
    expect(before.every((part) => part !== undefined)).toBe(true);

    const read = await t.config();
    expect(
      (await t.saveConfig({ ...read.config, colour: '#223344' }, read.version)).statusCode,
    ).toBe(200);
    expect(await operators()).toEqual(before);

    await t.setup({ departments: [{ name: 'Sales', permissions: {}, extra: {} }] });
    expect(await operators()).toEqual(before);
    expect((await partOf(t.client, t.id, 'staff-setup'))?.record).toMatchObject({
      departments: [{ name: 'Sales' }],
    });
  });
});

/** What each call answers while one part is broken, by what the part closes (the settings record's
 * parts are read each alone): the sign-in page, the phone app's description and the drawn icons by
 * the settings and the groups shown; signing in by the ways to sign in; a staff member's call by the
 * switches, the ways to sign in and the setup. A call not named goes on. */
const CLOSED: Record<PartName, string[]> = {
  config: ['page', 'manifest', 'icon', 'rootSave'],
  'settings-shown': ['page', 'manifest', 'icon', 'rootSave'],
  'signin-methods': ['signIn', 'staff', 'door', 'rootSignIn'],
  'staff-switches': ['signIn', 'staff'],
  'staff-setup': ['signIn', 'staff'],
  // read by the root's page and the copy of the lists' own fields alone: no call here
  'customer-setup': [],
  'product-setup': [],
  // read by the root's page, the list-fields copy, and a give or a change of an order that holds a value
  'order-fields': [],
  'delivery-fields': [],
  // read by the root's two code pages and the add and the confirm of an order alone: no call here
  'order-setup': [],
  'delivery-setup': [],
  // read at the owner's opening alone, and a part that does not read is no one asked
  'first-setup': [],
  // read at a press that runs the line of steps and by the lists' copy alone: none of these calls
  line: [],
  // read by the lists' copy, the root's own route and a press on an order or a delivery alone: none of these calls
  presses: [],
};
/** What a part not there answers: the settings are a 404 at the page, the phone app's description and
 * the drawn icons, and a save over them a 409; the groups shown, which every group is shown without, and
 * the setup, which is empty without, close nothing; the ways to sign in and the switches close what they
 * close broken. */
const ABSENT: Record<PartName, Record<string, number>> = {
  config: { page: 404, manifest: 404, icon: 404, rootSave: 409 },
  'settings-shown': {},
  'signin-methods': Object.fromEntries(CLOSED['signin-methods'].map((call) => [call, 500])),
  'staff-switches': Object.fromEntries(CLOSED['staff-switches'].map((call) => [call, 500])),
  'staff-setup': {},
  'customer-setup': {},
  'product-setup': {},
  'order-fields': {},
  'delivery-fields': {},
  'order-setup': {},
  'delivery-setup': {},
  'first-setup': {},
  line: {},
  presses: {},
};

async function probes(t: Awaited<ReturnType<typeof setup>>, clerk: { authId: string }) {
  const read = configDocSchema.safeParse((await t.rootCall.get('/api/config')).json());
  const version = read.success ? read.data.version : 'x';
  const status = async (answer: Promise<{ statusCode: number }>) => (await answer).statusCode;
  return {
    page: () => status(t.app.inject({ method: 'GET', url: '/api/config' })),
    manifest: () => status(t.app.app.inject({ method: 'GET', url: `/api/manifest/${CODE}` })),
    icon: () => status(t.app.app.inject({ method: 'GET', url: `/api/pictures/${CODE}/tab-icon` })),
    rootSave: () => status(t.saveConfig(startingConfig('Acme', { colour: '#334455' }), version)),
    signIn: async () =>
      (await signIn(t.app, { name: 'CLERK', password: 'Staff-pass-1!' })).response.statusCode,
    staff: () => status(t.as(clerk.authId).get('/api/staff-setup')),
    door: () => status(t.app.inject({ method: 'GET', url: '/api/auth/methods' })),
    rootSignIn: async () => (await signIn(t.app, t.ROOT)).response.statusCode,
  };
}

describe('A part of the settings record that does not read closes only what needs it', () => {
  it.each(PARTS)(
    '%s broken: the same calls answer a fault as the part’s own record did',
    async (name) => {
      const t = await setup();
      const clerk = await t.staff('CLERK', { own: { 'staff.canView': true } });
      const calls = await probes(t, clerk);
      await putPart(t.client, t.id, name, 'broken');

      for (const [call, run] of Object.entries(calls)) {
        const expected = CLOSED[name].includes(call) ? 500 : 200;
        expect(await run(), `${name} broken, ${call}`).toBe(expected);
      }
    },
  );

  it.each(PARTS)(
    '%s not there: what decision 5 says it closes, and the rest goes on',
    async (name) => {
      const t = await setup();
      const clerk = await t.staff('CLERK', { own: { 'staff.canView': true } });
      await putPart(t.client, t.id, 'settings-shown', {
        branding: true,
        languages: true,
        staff: true,
      });
      const calls = await probes(t, clerk);
      const record = (await t.client.getRecord(t.keys.settings))!;
      const { [name]: _gone, ...rest } = record.data as Record<string, unknown>;
      await t.client.putRecord(t.keys.settings, rest, record.tag);

      for (const [call, run] of Object.entries(calls)) {
        expect(await run(), `${name} absent, ${call}`).toBe(ABSENT[name][call] ?? 200);
      }
    },
  );

  it.each(PARTS)(
    '%s broken in a company as the operator makes it, whose owner is asked: her sign-in and `me` stand but where the part closes them',
    async (name) => {
      const t = await setup();
      const made = await t.app.app.inject({
        method: 'POST',
        url: '/api/operator/clients',
        headers: withAuth(t.op.authId),
        payload: { code: 'made-by-operator', name: 'Hoa Trading', ownerName: 'Nguyễn Thị Hoa' },
      });
      expect(made.statusCode).toBe(201);
      const { password } = made.json<{ password: string }>();
      const door = scoped(t.app.app, 'made-by-operator');
      const first = await signIn(door, { name: ROOT_NAME, password });
      expect(first.response.statusCode).toBe(200);
      const line = storedClientSchema.parse(
        (await t.client.getRecord(recordKeys.client('made-by-operator')))?.data,
      );
      await putPart(t.client, line.id, name, 'broken');

      const again = await signIn(door, { name: ROOT_NAME, password });
      const me = await door.inject({
        method: 'GET',
        url: ROUTES.me,
        headers: withAuth(first.body.authId),
      });

      expect(again.response.statusCode, `${name} broken, her sign-in`).toBe(
        CLOSED[name].includes('rootSignIn') ? 500 : 200,
      );
      expect(me.statusCode, `${name} broken, me`).toBeLessThan(500);
    },
  );

  it('names the part in the fault, in the log’s line, and never the key', async () => {
    const lines: string[] = [];
    const t = await setup({
      logger: { level: 'error', stream: { write: (line: string) => void lines.push(line) } },
    });
    await putPart(t.client, t.id, 'signin-methods', 'broken');
    const reply = await t.app.inject({ method: 'GET', url: '/api/auth/methods' });
    expect(reply.statusCode).toBe(500);
    expect(reply.body).not.toContain('settings');
    const logged = lines.join('');
    expect(logged).toContain('the sign-in methods do not parse');
    expect(logged).not.toContain(t.keys.settings);
  });
});

describe('The calls open to anyone name their fields one by one and carry no other part of the record', () => {
  it('sends the settings, their version, the pictures and the groups shown, and no mark of any other part', async () => {
    const t = await setup();
    await putPart(t.client, t.id, 'settings-shown', {
      branding: true,
      languages: true,
      staff: false,
      mark: 'MARK-SHOWN',
    });
    await putPart(t.client, t.id, 'signin-methods', {
      code: true,
      email: false,
      qr: true,
      passkey: false,
      mark: 'MARK-METHODS',
    });
    await putPart(t.client, t.id, 'staff-switches', { ...NO_SWITCHES, mark: 'MARK-SWITCHES' });
    await putPart(t.client, t.id, 'staff-setup', {
      departments: [],
      positions: [],
      extra: {},
      mark: 'MARK-SETUP',
    });
    await putPart(t.client, t.id, 'customer-setup', {
      customFields: [],
      mark: 'MARK-CUSTOMERS',
    });
    await putPart(t.client, t.id, 'product-setup', {
      customFields: [],
      mark: 'MARK-PRODUCTS',
    });
    await putPart(t.client, t.id, 'a-part-of-a-later-release' as PartName, { mark: 'MARK-LATER' });
    const held = (await t.client.getRecord(t.keys.settings))!;
    await t.client.putRecord(
      t.keys.settings,
      { ...(held.data as object), mark: 'MARK-RECORD' },
      held.tag,
    );

    const page = await t.app.inject({ method: 'GET', url: '/api/config' });
    const manifest = await t.app.app.inject({ method: 'GET', url: `/api/manifest/${CODE}` });
    const door = await t.app.inject({ method: 'GET', url: '/api/auth/methods' });

    for (const reply of [page, manifest, door]) expect(reply.statusCode).toBe(200);
    expect(Object.keys(page.json<object>()).sort()).toEqual([
      'config',
      'pictures',
      'shown',
      'version',
    ]);
    const doc = configDocSchema.parse(page.json());
    expect(doc.config).toEqual(startingConfig('Acme'));
    // The part was stored with three answers: each section added since reads as closed, and all eleven are named.
    expect(page.json<{ shown: object }>().shown).toEqual({
      branding: true,
      languages: true,
      staff: false,
      customers: false,
      orders: false,
      deliveries: false,
      reconcile: false,
      products: false,
      prices: false,
      stock: false,
      flow: false,
    });
    expect(door.json()).toEqual({ code: true, email: false, qr: true, passkey: false });
    const large = doc.pictures['app-icon']!.address;
    expect(manifest.json()).toEqual(
      manifestOf(CODE, doc.config, { small: smallAddress(large), large }),
    );
    for (const reply of [page, manifest, door]) expect(reply.body).not.toContain('MARK-');
  });
});
