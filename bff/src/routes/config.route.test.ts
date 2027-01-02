import {
  configDocSchema,
  conflictReplySchema,
  CStorageError,
  PICTURE_KINDS,
  settingsShownOf,
  type SettingsShown,
  type TenantConfig,
} from '@credo/shared';
import { partOf, putPart } from '../../tests/settings';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { recordingActivity } from '../../tests/audit';
import { signIn, tenantWithRoot, withAuth } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const company: TenantConfig = {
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

const imageOf = (bytes: number) =>
  `data:image/png;base64,${'A'.repeat(Math.floor(bytes / 3) * 4)}${bytes % 3 === 0 ? '' : bytes % 3 === 1 ? 'AA==' : 'AAA='}`;

async function rootSession(options: Parameters<typeof tenantWithRoot>[1] = {}) {
  const t = await tenantWithRoot(cs, options);
  const { body } = await signIn(t.app);
  const save = (config: unknown, version: string | null) =>
    t.app.inject({
      method: 'PUT',
      url: '/api/config',
      headers: withAuth(body.authId),
      payload: { config, version },
    });
  const read = () => t.app.inject({ method: 'GET', url: '/api/config' });
  return { ...t, authId: body.authId, save, read };
}

describe('The root sets the company’s name, logo and brand colour; every screen shows them, sign-in too', () => {
  it('a save that sends a logo is refused, 400, and stores nothing', async () => {
    const t = await rootSession();
    const saved = await t.save({ ...company }, null);
    const version = configDocSchema.parse(saved.json()).version;

    const refused = await t.save({ ...company, logo: imageOf(100) }, version);

    expect(refused.statusCode).toBe(400);
    expect(configDocSchema.parse((await t.read()).json()).version).toBe(version);
  });

  it('saves the settings and serves them to a caller who has not signed in', async () => {
    const t = await rootSession();
    const saved = await t.save(company, null);
    expect(saved.statusCode).toBe(200);

    const read = await t.read();
    expect(read.statusCode).toBe(200);
    // 21: each picture is named in the reply itself: none stored is null, an icon's the drawn one
    expect(read.json<{ pictures: unknown }>().pictures).toEqual({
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
    const doc = configDocSchema.parse(read.json());
    expect(doc.config).toEqual(company);
    expect(doc.version).toBe(configDocSchema.parse(saved.json()).version);
  });

  it('names each picture by its kind, whatever order the kinds are listed in', async () => {
    const t = await rootSession();
    await t.save(company, null);
    // A kind inserted before another reorders the list: the reply must not follow the position.
    const kinds = PICTURE_KINDS as unknown as string[];
    const order = [...kinds];
    kinds.reverse();
    try {
      const pictures = (await t.read()).json<{
        pictures: Record<string, { address: string } | null>;
      }>().pictures;
      expect(pictures.logo).toBeNull();
      expect(pictures['logo-on-colour']).toBeNull();
      expect(pictures['tab-icon']?.address).toContain('/tab-icon?');
      expect(pictures['app-icon']?.address).toContain('/app-icon?');
    } finally {
      kinds.splice(0, kinds.length, ...order);
    }
  });

  it('answers 404 before the settings exist, and refuses a save by a caller who has not signed in', async () => {
    const t = await rootSession();
    expect((await t.read()).statusCode).toBe(404);
    const anonymous = await t.app.inject({
      method: 'PUT',
      url: '/api/config',
      payload: { config: company, version: null },
    });
    expect(anonymous.statusCode).toBe(401);
    expect(await partOf(t.client, t.id, 'config')).toBeUndefined();
  });

  it('keeps the name trimmed', async () => {
    const t = await rootSession();
    await t.save({ ...company, name: '  Công ty Đại Việt  ' }, null);
    expect(configDocSchema.parse((await t.read()).json()).config.name).toBe('Công ty Đại Việt');
  });
});

describe('The phone of a paper slip that is off is told to whoever is signed in alone', () => {
  const phone = '0907500001';
  const off = { ...company, deliverySlip: { on: false, phone } };

  /** The settings as a caller reads them: signed in by the handle given, or not at all. */
  const slipAs = async (t: Awaited<ReturnType<typeof rootSession>>, authId?: string) =>
    configDocSchema.parse(
      (
        await t.app.inject({
          method: 'GET',
          url: '/api/config',
          headers: authId === undefined ? {} : withAuth(authId),
        })
      ).json(),
    ).config.deliverySlip;

  it('leaves it out for a caller with no session or a dead one, and tells it to one signed in', async () => {
    const t = await rootSession();
    expect((await t.save(off, null)).statusCode).toBe(200);

    expect(await slipAs(t)).toEqual({ on: false });
    expect(await slipAs(t, 'no.session')).toEqual({ on: false });
    expect(await slipAs(t, t.authId)).toEqual({ on: false, phone });
  });

  it('answers 503, and no settings, where the session cannot be read: an outage is no sign-out', async () => {
    let down = false;
    const t = await rootSession({
      wrap: (client) => ({
        ...client,
        getRecord: async (key) => {
          if (down && key.includes('.session.')) throw new CStorageError(500, 'down');
          return await client.getRecord(key);
        },
      }),
    });
    await t.save(off, null);
    down = true;

    const read = await t.app.inject({
      method: 'GET',
      url: '/api/config',
      headers: withAuth(t.authId),
    });

    expect(read.statusCode).toBe(503);
    expect(read.body).not.toContain(phone);
  });

  it('tells it to everybody while the slip is printed', async () => {
    const t = await rootSession();
    await t.save({ ...company, deliverySlip: { on: true, phone } }, null);

    expect(await slipAs(t)).toEqual({ on: true, phone });
  });

  it('keeps it through a save of the settings as they were read before the sign-in, the deliveries’ group hidden too', async () => {
    const t = await rootSession();
    const version = configDocSchema.parse((await t.save(off, null)).json()).version;
    await putPart(t.client, t.id, 'settings-shown', {
      ...settingsShownOf(),
      deliveries: false,
    });
    const read = configDocSchema.parse((await t.read()).json()).config;

    const saved = await t.save({ ...read, colour: '#112233' }, version);

    expect(saved.statusCode).toBe(200);
    expect(configDocSchema.parse(saved.json()).config.deliverySlip).toEqual({ on: false, phone });
  });

  it('takes another number, and none where the slip is printed with none', async () => {
    const t = await rootSession();
    let version = configDocSchema.parse((await t.save(off, null)).json()).version;
    const slipSaved = async (deliverySlip: object) => {
      const doc = configDocSchema.parse(
        (await t.save({ ...company, deliverySlip }, version)).json(),
      );
      version = doc.version;
      return doc.config.deliverySlip;
    };

    const other = { on: false, phone: '0907500002' };
    expect(await slipSaved(other)).toEqual(other);
    expect(await slipSaved({ on: true })).toEqual({ on: true });
  });
});

describe('A config that does not parse is refused on save and stops the boot', () => {
  it('refuses a save that does not parse, 400, and keeps what was stored', async () => {
    const t = await rootSession();
    await t.save(company, null);
    const stored = await partOf(t.client, t.id, 'config');
    const bad = await t.save({ ...company, colour: 'green' }, stored?.v ?? null);
    expect(bad.statusCode).toBe(400);
    expect(bad.json<{ details: string }>().details).toContain('colour');
    expect(await partOf(t.client, t.id, 'config')).toEqual(stored);
  });

  it('refuses a save whose version is not a tag c-storage could have sent, 400, before c-storage', async () => {
    const t = await rootSession();
    await t.save(company, null);
    const stored = await partOf(t.client, t.id, 'config');
    for (const version of ['v1', '', 'not a tag']) {
      const refused = await t.save({ ...company, name: 'Changed' }, version);
      expect(refused.statusCode, version).toBe(400);
      expect(refused.json<{ details: string }>().details).toContain('version');
    }
    expect(await partOf(t.client, t.id, 'config')).toEqual(stored);
  });

  it('refuses a body that is not a config and a bad language set', async () => {
    const t = await rootSession();
    const notObject = await t.app.inject({
      method: 'PUT',
      url: '/api/config',
      headers: { ...withAuth(t.authId), 'content-type': 'application/json' },
      payload: '"not a config"',
    });
    expect(notObject.statusCode).toBe(400);
    expect(notObject.json<{ details: string }>().details).toMatch(/^body: /);
    const noDefault = await t.save({ ...company, languages: ['en'], defaultLanguage: 'vi' }, null);
    expect(noDefault.statusCode).toBe(400);
    expect(await partOf(t.client, t.id, 'config')).toBeUndefined();
  });

  it('answers 500 for a stored config that does not parse, never another tenant’s settings', async () => {
    const t = await rootSession();
    await putPart(t.client, t.id, 'config', { name: 'half a config' });
    const read = await t.read();
    expect(read.statusCode).toBe(500);
    expect(read.json()).toEqual({ error: 'Internal error' });
  });
});

describe('A save over a newer one is refused, 409, and the page offers the newer one', () => {
  it('refuses a save made from a version that moved and answers the newer settings', async () => {
    const t = await rootSession();
    const first = configDocSchema.parse((await t.save(company, null)).json());
    const second = configDocSchema.parse(
      (await t.save({ ...company, name: 'Saved by another admin' }, first.version)).json(),
    );
    expect(second.version).not.toBe(first.version);

    const stale = await t.save({ ...company, name: 'Saved from the old page' }, first.version);
    expect(stale.statusCode).toBe(409);
    expect(conflictReplySchema.parse(stale.json()).current).toEqual(second);
    expect(configDocSchema.parse((await t.read()).json())).toEqual(second);

    const retried = await t.save({ ...company, name: 'Saved from the old page' }, second.version);
    expect(retried.statusCode).toBe(200);
  });

  it('refuses a first save when settings already exist, and a save of settings that are gone', async () => {
    const t = await rootSession();
    const first = configDocSchema.parse((await t.save(company, null)).json());
    const again = await t.save({ ...company, name: 'Second first save' }, null);
    expect(again.statusCode).toBe(409);
    expect(conflictReplySchema.parse(again.json()).current).toEqual(first);

    await t.client.removeRecord(t.keys.settings);
    const gone = await t.save(company, first.version);
    expect(gone.statusCode).toBe(409);
    expect(conflictReplySchema.parse(gone.json()).current).toBeNull();
  });
});

const SWITCHES = ['whiteHeader', 'whiteMenu', 'menuIcons'] as const;

describe('The root turns the white header, the white menu and the menu’s icons on, each apart', () => {
  it('reads a record stored before the three existed as the two white ones off and the icons on', async () => {
    const t = await rootSession();
    const { whiteHeader, whiteMenu, menuIcons, ...before } = company;
    expect([whiteHeader, whiteMenu, menuIcons]).toEqual([false, false, false]);
    await putPart(t.client, t.id, 'config', before);
    const read = await t.read();
    expect(read.statusCode).toBe(200);
    const config = configDocSchema.parse(read.json()).config;
    expect(SWITCHES.map((name) => config[name])).toEqual([false, false, true]);
  });

  it('saves any one on and reads back so, the other two off, for every caller', async () => {
    for (const on of SWITCHES) {
      const t = await rootSession();
      const saved = await t.save({ ...company, [on]: true }, null);
      expect(saved.statusCode, on).toBe(200);
      const read = configDocSchema.parse((await t.read()).json());
      expect(read.config, on).toEqual({ ...company, [on]: true });
      expect(read.version).toBe(configDocSchema.parse(saved.json()).version);
      const stored = await partOf(t.client, t.id, 'config');
      expect((stored?.record as Record<string, unknown>)[on], on).toBe(true);
    }
  });

  it('refuses a switch that is no boolean, 400, and keeps the record', async () => {
    const t = await rootSession();
    await t.save(company, null);
    const stored = await partOf(t.client, t.id, 'config');
    for (const name of SWITCHES) {
      for (const value of ['true', 1, 0, null, 'on']) {
        const refused = await t.save({ ...company, [name]: value }, stored?.v ?? null);
        expect(refused.statusCode, `${name} ${String(value)}`).toBe(400);
        expect(refused.json<{ details: string }>().details).toContain(name);
      }
    }
    expect(await partOf(t.client, t.id, 'config')).toEqual(stored);
  });
});

describe('A department, a position or a person may be allowed to change the company’s settings', () => {
  const save = (
    call: { send: (m: 'PUT', u: string, p: object) => unknown },
    version: string | null,
  ) =>
    call.send('PUT', '/api/config', {
      config: { ...company, name: 'Renamed' },
      version,
    }) as Promise<{
      statusCode: number;
    }>;

  it('lets whoever the department, the position or the person allows save the settings, and refuses a person none of them allows, 403, writing nothing', async () => {
    const t = await staffTenant(cs);
    const first = await t.rootCall.send('PUT', '/api/config', { config: company, version: null });
    const version = configDocSchema.parse(first.json()).version;
    const byDepartment = await t.staff('BY-DEPT', { department: { 'settings.canEdit': true } });
    const byPosition = await t.staff('BY-POS', { position: { 'settings.canEdit': true } });
    const byPerson = await t.staff('BY-SELF', { own: { 'settings.canEdit': true } });
    const refused = await t.staff('NOT-ALLOWED', {
      own: {
        'staff.canView': true,
        'staff.canEdit': true,
        'staff.canCreate': true,
        'staff.canDelete': true,
      },
    });

    expect((await save(refused.call, version)).statusCode).toBe(403);
    expect(
      configDocSchema.parse((await t.app.inject({ method: 'GET', url: '/api/config' })).json()),
    ).toEqual({
      config: company,
      version,
      pictures: {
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
      },
    });

    let latest = version;
    for (const allowed of [byDepartment, byPosition, byPerson]) {
      const saved = await save(allowed.call, latest);
      expect(saved.statusCode).toBe(200);
      latest = configDocSchema.parse((saved as unknown as { json: () => unknown }).json()).version;
    }
    expect(
      configDocSchema.parse((await t.app.inject({ method: 'GET', url: '/api/config' })).json())
        .config.name,
    ).toBe('Renamed');
  });

  it('refuses a switch saved by a person the right does not allow, 403, and keeps the switches', async () => {
    const t = await staffTenant(cs);
    const first = await t.rootCall.send('PUT', '/api/config', { config: company, version: null });
    const version = configDocSchema.parse(first.json()).version;
    const refused = await t.staff('NO-SWITCH', { own: { 'staff.canView': true } });
    const stored = await partOf(t.client, t.id, 'config');

    const answer = await refused.call.send('PUT', '/api/config', {
      config: { ...company, whiteHeader: true, whiteMenu: true, menuIcons: true },
      version,
    });
    expect(answer.statusCode).toBe(403);
    expect(await partOf(t.client, t.id, 'config')).toEqual(stored);
    expect(
      configDocSchema.parse((await t.app.inject({ method: 'GET', url: '/api/config' })).json())
        .config,
    ).toEqual(company);
  });

  it('takes a withdrawn right at the person’s next step, with no new sign-in', async () => {
    const t = await staffTenant(cs);
    const saved = await t.rootCall.send('PUT', '/api/config', { config: company, version: null });
    const version = configDocSchema.parse(saved.json()).version;
    const person = await t.staff('EDITOR', { own: { 'settings.canEdit': true } });
    const doc = await personCalls.doc(t.rootCall, person.employee.id);
    await t.rootCall.send('PUT', `/api/employees/${person.employee.id}`, {
      version: doc.version,
      name: doc.employee.name,
      extra: {},
      permissions: { 'settings.canEdit': false },
    });

    expect((await save(person.call, version)).statusCode).toBe(403);
  });
});

describe('The root types a formatted name and a description, which every screen reads', () => {
  it('keeps the formatted name as typed and the description trimmed', async () => {
    const t = await rootSession();
    const formattedName = ' <b>Đại</b><br>Việt ';
    const saved = await t.save({ ...company, formattedName, description: '  Vật liệu  ' }, null);
    expect(saved.statusCode).toBe(200);

    const config = configDocSchema.parse((await t.read()).json()).config;
    expect(config.formattedName).toBe(formattedName);
    expect(config.description).toBe('Vật liệu');
  });

  it('reads a record stored before both existed as both empty', async () => {
    const t = await rootSession();
    const { formattedName, description, ...before } = company;
    expect([formattedName, description]).toEqual(['', '']);
    await putPart(t.client, t.id, 'config', before);

    const config = configDocSchema.parse((await t.read()).json()).config;
    expect([config.formattedName, config.description]).toEqual(['', '']);
  });

  it('refuses a formatted name past 1,000 characters or a description past 200, 400, keeping the record', async () => {
    const t = await rootSession();
    await t.save(company, null);
    const stored = await partOf(t.client, t.id, 'config');
    for (const bad of [
      { formattedName: 'a'.repeat(1001) },
      { description: 'a'.repeat(201) },
      { formattedName: 7 },
    ]) {
      const refused = await t.save({ ...company, ...bad }, stored?.v ?? null);
      expect(refused.statusCode, JSON.stringify(Object.keys(bad))).toBe(400);
    }
    expect(await partOf(t.client, t.id, 'config')).toEqual(stored);
    const longest = await t.save(
      { ...company, formattedName: 'a'.repeat(1000), description: 'a'.repeat(200) },
      stored?.v ?? null,
    );
    expect(longest.statusCode).toBe(200);
  });
});

describe('The company’s own settings save is logged with the settings before and after', () => {
  it('logs the settings before and after, never the version or the pictures', async () => {
    const recorded = recordingActivity();
    const t = await tenantWithRoot(cs, { activity: recorded.client });
    const { body } = await signIn(t.app);
    const save = (config: unknown, version: string | null) =>
      t.app.inject({
        method: 'PUT',
        url: '/api/config',
        headers: withAuth(body.authId),
        payload: { config, version },
      });
    const first = configDocSchema.parse((await save(company, null)).json());
    const start = recorded.entries.length;

    await save({ ...company, name: 'Renamed' }, first.version);

    const entry = recorded.entries.slice(start).find((one) => one.action === 'config.save');
    expect(entry?.memo).toMatchObject({
      outcome: 'saved',
      before: company,
      after: { ...company, name: 'Renamed' },
    });
    expect(JSON.stringify(entry)).not.toContain(first.version);
  });
});

describe('A change to a group the company is not shown is refused, whoever sends it', () => {
  /** A company with its settings saved, and the groups shown as the operator left them. */
  async function hidden(shown: Partial<SettingsShown>) {
    const recorded = recordingActivity();
    const t = await tenantWithRoot(cs, { activity: recorded.client });
    const { body } = await signIn(t.app);
    const save = (config: unknown, version: string | null) =>
      t.app.inject({
        method: 'PUT',
        url: '/api/config',
        headers: withAuth(body.authId),
        payload: { config, version },
      });
    const first = configDocSchema.parse((await save(company, null)).json());
    await putPart(t.client, t.id, 'settings-shown', { ...settingsShownOf(), ...shown });
    return { ...t, save, first, recorded };
  }

  it('refuses a changed field of a hidden group, 403, writes nothing and logs it refused', async () => {
    const t = await hidden({ branding: false });

    const refused = await t.save({ ...company, name: 'Renamed' }, t.first.version);

    expect(refused.statusCode).toBe(403);
    const read = configDocSchema.parse(
      (await t.app.inject({ method: 'GET', url: '/api/config' })).json(),
    );
    expect(read.config.name).toBe(company.name);
    expect(read.version).toBe(t.first.version);
    const entry = t.recorded.entries.filter((one) => one.action === 'config.save').at(-1);
    expect(entry?.memo).toMatchObject({ outcome: 'refused' });
  });

  it('refuses the company’s own change of its mark letters while Branding is hidden: 403, writing nothing', async () => {
    const t = await hidden({ branding: false });

    const refused = await t.save({ ...company, markLetters: 'TH' }, t.first.version);

    expect(refused.statusCode).toBe(403);
    const read = configDocSchema.parse(
      (await t.app.inject({ method: 'GET', url: '/api/config' })).json(),
    );
    expect(read.config.markLetters).toBeUndefined();
    expect(read.version).toBe(t.first.version);
  });

  it('passes the same save with the hidden group as stored, and a change to the group shown', async () => {
    const t = await hidden({ branding: false });

    const saved = await t.save(
      { ...company, languages: ['en'], defaultLanguage: 'en' },
      t.first.version,
    );

    expect(saved.statusCode).toBe(200);
    expect(configDocSchema.parse(saved.json()).config.languages).toEqual(['en']);
  });

  it('answers 409, not 403, where the version moved since the page read it: the hidden group changed meanwhile, the save is of a group shown', async () => {
    const t = await hidden({ branding: false });
    // The operator renames the company (a hidden group) after the root's page read the settings.
    await putPart(t.client, t.id, 'config', { ...company, name: 'Renamed by credo' });

    const answer = await t.save(
      { ...company, languages: ['en'], defaultLanguage: 'en' },
      t.first.version,
    );

    expect(answer.statusCode).toBe(409);
    expect(conflictReplySchema.parse(answer.json()).current?.config.name).toBe('Renamed by credo');
  });

  it('refuses a changed prices switch while Giá bán is hidden, and passes the switch as stored', async () => {
    const t = await hidden({ prices: false });

    const refused = await t.save({ ...company, prices: false }, t.first.version);

    expect(refused.statusCode).toBe(403);
    const asStored = await t.save({ ...company, name: 'Renamed' }, t.first.version);
    expect(asStored.statusCode).toBe(200);
    const read = configDocSchema.parse(asStored.json());
    expect(read.config.prices).toBeUndefined();
    const opened = await hidden({ prices: true });
    expect(
      (await opened.save({ ...company, prices: false }, opened.first.version)).statusCode,
    ).toBe(200);
  });

  it('refuses a changed stock switch while Tồn kho is hidden, passes the switch as stored, and saves it where the section is shown', async () => {
    const t = await hidden({ stock: false });

    const refused = await t.save({ ...company, stock: false }, t.first.version);

    expect(refused.statusCode).toBe(403);
    const asStored = await t.save({ ...company, name: 'Renamed' }, t.first.version);
    expect(asStored.statusCode).toBe(200);
    expect(configDocSchema.parse(asStored.json()).config.stock).toBeUndefined();
    const opened = await hidden({ stock: true });
    const saved = await opened.save({ ...company, stock: false }, opened.first.version);
    expect(saved.statusCode).toBe(200);
    expect(configDocSchema.parse(saved.json()).config.stock).toBe(false);
    const read = await opened.app.inject({ method: 'GET', url: '/api/config' });
    expect(configDocSchema.parse(read.json()).shown?.stock).toBe(true);
  });

  it('reconcile-toggle#2: refuses a changed reconcile switch while Đối soát is hidden, passes it as stored, and saves it where the section is shown', async () => {
    const t = await hidden({ reconcile: false });

    const refused = await t.save({ ...company, reconcile: false }, t.first.version);

    expect(refused.statusCode).toBe(403);
    const asStored = await t.save({ ...company, name: 'Renamed' }, t.first.version);
    expect(asStored.statusCode).toBe(200);
    expect(configDocSchema.parse(asStored.json()).config.reconcile).toBeUndefined();
    const opened = await hidden({ reconcile: true });
    const saved = await opened.save({ ...company, reconcile: false }, opened.first.version);
    expect(saved.statusCode).toBe(200);
    expect(configDocSchema.parse(saved.json()).config.reconcile).toBe(false);
    const read = await opened.app.inject({ method: 'GET', url: '/api/config' });
    expect(configDocSchema.parse(read.json()).shown?.reconcile).toBe(true);
  });

  it.each([
    ['failReasons', 'deliveries'],
    ['cancelReasons', 'orders'],
  ] as const)(
    'refuses a changed list of %s while the section of the %s is hidden, and saves it where it is shown',
    async (field, section) => {
      const t = await hidden({ [section]: false });

      const refused = await t.save({ ...company, [field]: ['Sai hàng'] }, t.first.version);

      expect(refused.statusCode).toBe(403);
      expect((await partOf(t.client, t.id, 'config'))?.record).not.toHaveProperty(field);
      const opened = await hidden({ [section]: true });
      const saved = await opened.save({ ...company, [field]: ['Sai hàng'] }, opened.first.version);
      expect(saved.statusCode).toBe(200);
      expect(configDocSchema.parse(saved.json()).config[field]).toEqual(['Sai hàng']);
    },
  );

  it.each([
    ['owedLate', true],
    ['repackOnCorrect', true],
    ['usualPlaces', true],
    ['orderMemos', true],
    ['deliverTomorrow', true],
    ['orderAgain', true],
    ['rowGoods', true],
    ['orderByMessage', true],
    ['speakMessage', true],
    ['quantityPicks', [5, 10]],
  ] as const)(
    'refuses a changed %s while the section of the orders is hidden, and saves it where it is shown',
    async (field, value) => {
      const t = await hidden({ orders: false });

      const refused = await t.save({ ...company, [field]: value }, t.first.version);

      expect(refused.statusCode).toBe(403);
      expect((await partOf(t.client, t.id, 'config'))?.record).not.toHaveProperty(field);
      const opened = await hidden({ orders: true });
      const saved = await opened.save({ ...company, [field]: value }, opened.first.version);
      expect(saved.statusCode).toBe(200);
      expect(configDocSchema.parse(saved.json()).config[field]).toEqual(value);
    },
  );

  it('refuses a changed changedMark while the delivery notes’ section is hidden, and saves it where it is shown', async () => {
    const t = await hidden({ deliveries: false });

    const refused = await t.save({ ...company, changedMark: true }, t.first.version);

    expect(refused.statusCode).toBe(403);
    const opened = await hidden({ deliveries: true });
    const saved = await opened.save({ ...company, changedMark: true }, opened.first.version);
    expect(saved.statusCode).toBe(200);
    expect(configDocSchema.parse(saved.json()).config.changedMark).toBe(true);
  });

  it('refuses a changed language while Languages is hidden, and still serves everything to read', async () => {
    const t = await hidden({ languages: false });

    const refused = await t.save({ ...company, defaultLanguage: 'en' }, t.first.version);

    expect(refused.statusCode).toBe(403);
    const read = await t.app.inject({ method: 'GET', url: '/api/config' });
    expect(read.statusCode).toBe(200);
    expect(configDocSchema.parse(read.json()).config).toEqual(company);
  });
});
