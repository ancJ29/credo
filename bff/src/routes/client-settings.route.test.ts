import { deflateSync } from 'node:zlib';
import {
  clientPictureRoute,
  conflictReplySchema,
  clientSettingsRoute,
  configDocSchema,
  type ConfigDoc,
  drawIcon,
  MAX_LOGO_BYTES,
  pngOf,
  type CStorageClient,
  recordKeys,
  settingsShownSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { staffTenant } from '../../tests/staff';
import { seedTenant, withAuth } from '../../tests/tenant';
import { startingConfig } from '../records/clients';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** A company with its settings stored, an operator signed in, and the call to the settings. */
async function setup(options: Parameters<typeof staffTenant>[1] = {}) {
  const t = await staffTenant(cs, options);
  await t.client.putRecord(t.keys.config, startingConfig('Acme'), null);
  // The operator's routes carry no client's code: the app itself, not the scoped one.
  const op = await joinedOperator({ ...t, app: t.app.app });
  const call = (code = t.code, headers: Record<string, string> = withAuth(op.authId)) =>
    t.app.app.inject({ method: 'GET', url: clientSettingsRoute(code), headers });
  const put = (
    payload: unknown,
    code = t.code,
    headers: Record<string, string> = withAuth(op.authId),
  ) =>
    t.app.app.inject({
      method: 'PUT',
      url: clientSettingsRoute(code),
      headers,
      payload: payload as object,
    });
  const putPicture = (
    kind: string,
    payload: unknown,
    code = t.code,
    headers: Record<string, string> = withAuth(op.authId),
  ) =>
    t.app.app.inject({
      method: 'PUT',
      url: clientPictureRoute(code, kind),
      headers,
      payload: payload as object,
    });
  const read = async (code = t.code) => configDocSchema.parse((await call(code)).json());
  /** Another company in the same service, with settings of its own. */
  const another = async (code: string, name: string) => {
    const id = await seedTenant(t.client, code);
    await t.client.putRecord(recordKeys.tenant(id).config, startingConfig(name), null);
    return id;
  };
  const records = async () =>
    (await t.client.listRecords('tenant.')).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, call, put, putPicture, read, another, records };
}

describe('credo’s operator reads a client’s settings', () => {
  it('reads the settings with their version and its pictures, as the company is served them', async () => {
    const t = await setup();
    const recordsBefore = await t.records();

    const read = await t.call();

    expect(read.statusCode).toBe(200);
    const doc = configDocSchema.parse(read.json());
    const served = (await t.app.inject({ method: 'GET', url: '/api/config' })).json<ConfigDoc>();
    expect(doc).toEqual(served);
    expect(doc.config.name).toBe('Acme');
    expect(doc.version).toMatch(/^[0-9a-f]{64}$/);
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('reads the client the code names and never another’s', async () => {
    const t = await setup();
    await t.another('hoa-sen', 'Hoa Sen');

    expect(configDocSchema.parse((await t.call('hoa-sen')).json()).config.name).toBe('Hoa Sen');
    expect(configDocSchema.parse((await t.call()).json()).config.name).toBe('Acme');
  });

  it('is a 404 for a client whose settings are not stored', async () => {
    const t = await setup();
    await seedTenant(t.client, 'bare-co');

    expect((await t.call('bare-co')).statusCode).toBe(404);
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code, a 404 for an unknown client', async () => {
    const t = await setup();

    for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
      expect((await t.call(t.code, headers)).statusCode).toBe(401);
    }
    expect((await t.call('Not A Code')).statusCode).toBe(400);
    expect((await t.call('nobody-here')).statusCode).toBe(404);
  });

  it('is a 409 while the client moves', async () => {
    const t = await setup();
    const line = await t.client.getRecord(recordKeys.client(t.code));
    await t.client.putRecord(
      recordKeys.client(t.code),
      { ...(line?.data as object), move: { form: 'copying', to: 'zz', markedAt: 1 } },
      line?.tag ?? null,
    );

    expect((await t.call()).statusCode).toBe(409);
  });
});

describe('credo’s operator saves a client’s settings', () => {
  const NEW = {
    name: 'Hoa Sen Mới',
    formattedName: 'Hoa Sen Mới Co.',
    description: 'Imported',
    colour: '#2f7d6d',
    whiteHeader: true,
    whiteMenu: true,
    menuIcons: false,
    languages: ['en', 'vi'],
    defaultLanguage: 'en',
  };
  const withNew = async (t: Awaited<ReturnType<typeof setup>>) => {
    const was = await t.read();
    return { was, config: { ...was.config, ...NEW } };
  };

  it('saves the settings over the version read, reads them back anew and serves them to the company’s own app', async () => {
    const t = await setup();
    const { was, config } = await withNew(t);

    const saved = await t.put({ config, version: was.version });

    expect(saved.statusCode).toBe(200);
    const doc = configDocSchema.parse(saved.json());
    expect(doc.config).toEqual(config);
    expect(doc.version).not.toBe(was.version);
    expect(doc).toEqual(await t.read());
    const served = (await t.app.inject({ method: 'GET', url: '/api/config' })).json<ConfigDoc>();
    expect(served).toEqual(doc);
  });

  it('answers each value the settings’ schema refuses with a 400 naming it, and writes nothing', async () => {
    const t = await setup();
    const { was, config } = await withNew(t);
    const before = await t.records();
    // The setting each refused value is named by in the reply's details: the schema's own path.
    const bad: Array<[string, object, string]> = [
      ['name', { ...config, name: '' }, 'config.name'],
      ['colour', { ...config, colour: 'green' }, 'config.colour'],
      ['languages', { ...config, languages: ['vi', 'vi'] }, 'config.languages'],
      [
        'defaultLanguage',
        { ...config, languages: ['vi'], defaultLanguage: 'en' },
        'config.languages',
      ],
      ['nothing', { ...config, nothing: 1 }, 'config'],
    ];

    for (const [field, body, path] of bad) {
      const refused = await t.put({ config: body, version: was.version });
      expect(refused.statusCode, field).toBe(400);
      const { details } = refused.json<{ details: string }>();
      expect(details, field).toContain(`${path}: `);
      for (const other of ['name', 'colour']) {
        if (other !== field) expect(details, field).not.toContain(`config.${other}: `);
      }
      if (field === 'nothing') expect(details).toContain('nothing');
    }
    expect((await t.put({ config, version: 'not-a-tag' })).statusCode).toBe(400);
    expect((await t.put({ config })).statusCode).toBe(400);
    expect(await t.records()).toEqual(before);
  });

  it('is a 409 holding the settings now for an old version, writes nothing, and the next save over that version lands', async () => {
    const t = await setup();
    const { was, config } = await withNew(t);
    await t.put({ config: { ...was.config, name: 'First' }, version: was.version });
    const now = await t.read();
    const before = await t.records();

    const late = await t.put({ config, version: was.version });

    expect(late.statusCode).toBe(409);
    expect(late.json()).toMatchObject({ error: 'Conflict', current: now });
    expect(await t.records()).toEqual(before);
    expect((await t.put({ config, version: now.version })).statusCode).toBe(200);
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code, a 404 for an unknown client', async () => {
    const t = await setup();

    for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
      expect((await t.call(t.code, headers)).statusCode).toBe(401);
    }
    expect((await t.call('Not A Code')).statusCode).toBe(400);
    expect((await t.call('nobody-here')).statusCode).toBe(404);
  });

  it('is a 409 while the client moves', async () => {
    const t = await setup();
    const line = await t.client.getRecord(recordKeys.client(t.code));
    await t.client.putRecord(
      recordKeys.client(t.code),
      { ...(line?.data as object), move: { form: 'copying', to: 'zz', markedAt: 1 } },
      line?.tag ?? null,
    );

    expect((await t.call()).statusCode).toBe(409);
  });
});

describe('credo’s operator saves a client’s settings', () => {
  const NEW = {
    name: 'Hoa Sen Mới',
    formattedName: 'Hoa Sen Mới Co.',
    description: 'Imported',
    colour: '#2f7d6d',
    whiteHeader: true,
    whiteMenu: true,
    menuIcons: false,
    languages: ['en', 'vi'],
    defaultLanguage: 'en',
  };
  const withNew = async (t: Awaited<ReturnType<typeof setup>>) => {
    const was = await t.read();
    return { was, config: { ...was.config, ...NEW } };
  };

  it('saves the settings over the version read, reads them back anew and serves them to the company’s own app', async () => {
    const t = await setup();
    const { was, config } = await withNew(t);

    const saved = await t.put({ config, version: was.version });

    expect(saved.statusCode).toBe(200);
    const doc = configDocSchema.parse(saved.json());
    expect(doc.config).toEqual(config);
    expect(doc.version).not.toBe(was.version);
    expect(doc).toEqual(await t.read());
    const served = (await t.app.inject({ method: 'GET', url: '/api/config' })).json<ConfigDoc>();
    expect(served).toEqual(doc);
  });

  it('answers each value the settings’ schema refuses with a 400 naming it, and writes nothing', async () => {
    const t = await setup();
    const { was, config } = await withNew(t);
    const before = await t.records();
    // The setting each refused value is named by in the reply's details: the schema's own path.
    const bad: Array<[string, object, string]> = [
      ['name', { ...config, name: '' }, 'config.name'],
      ['colour', { ...config, colour: 'green' }, 'config.colour'],
      ['languages', { ...config, languages: ['vi', 'vi'] }, 'config.languages'],
      [
        'defaultLanguage',
        { ...config, languages: ['vi'], defaultLanguage: 'en' },
        'config.languages',
      ],
      ['nothing', { ...config, nothing: 1 }, 'config'],
    ];

    for (const [field, body, path] of bad) {
      const refused = await t.put({ config: body, version: was.version });
      expect(refused.statusCode, field).toBe(400);
      const { details } = refused.json<{ details: string }>();
      expect(details, field).toContain(`${path}: `);
      for (const other of ['name', 'colour']) {
        if (other !== field) expect(details, field).not.toContain(`config.${other}: `);
      }
      if (field === 'nothing') expect(details).toContain('nothing');
    }
    expect((await t.put({ config, version: 'not-a-tag' })).statusCode).toBe(400);
    expect((await t.put({ config })).statusCode).toBe(400);
    expect(await t.records()).toEqual(before);
  });

  it('is a 409 holding the settings now for an old version, writes nothing, and the next save over that version lands', async () => {
    const t = await setup();
    const { was, config } = await withNew(t);
    await t.put({ config: { ...was.config, name: 'First' }, version: was.version });
    const now = await t.read();
    const before = await t.records();

    const late = await t.put({ config, version: was.version });

    expect(late.statusCode).toBe(409);
    expect(late.json()).toMatchObject({ error: 'Conflict', current: now });
    expect(await t.records()).toEqual(before);
    expect((await t.put({ config, version: now.version })).statusCode).toBe(200);
  });

  it('is a 409 for a record that moves between the read and the write', async () => {
    const t = await setup();
    const { was, config } = await withNew(t);
    // The record changes behind the route: its version is no longer the one the page read.
    await t.client.putRecord(t.keys.config, { ...was.config, name: 'Elsewhere' }, was.version);

    const late = await t.put({ config, version: was.version });

    expect(late.statusCode).toBe(409);
    expect(configDocSchema.parse(late.json<{ current: unknown }>().current).config.name).toBe(
      'Elsewhere',
    );
    expect((await t.read()).config.name).toBe('Elsewhere');
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code, a 404 for an unknown client', async () => {
    const t = await setup();
    const { was, config } = await withNew(t);
    const body = { config, version: was.version };
    const before = await t.records();

    for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
      expect((await t.put(body, t.code, headers)).statusCode).toBe(401);
    }
    expect((await t.put(body, 'Not A Code')).statusCode).toBe(400);
    expect((await t.put(body, 'nobody-here')).statusCode).toBe(404);
    expect(await t.records()).toEqual(before);
  });

  it('is a 409 while the client moves, before the body is read', async () => {
    const t = await setup();
    const line = await t.client.getRecord(recordKeys.client(t.code));
    await t.client.putRecord(
      recordKeys.client(t.code),
      { ...(line?.data as object), move: { form: 'copying', to: 'zz', markedAt: 1 } },
      line?.tag ?? null,
    );

    expect((await t.put({ nonsense: true })).statusCode).toBe(409);
  });

  it('saves the settings, a picture and a copy of one for the operator while credo shows the company none of the groups', async () => {
    const t = await setup();
    await t.another('hoa-sen', 'Hoa Sen');
    const source = await t.putPicture('logo', { picture: image(7, 5), version: null }, 'hoa-sen');
    const from = {
      code: 'hoa-sen',
      version: configDocSchema.parse(source.json()).pictures.logo!.version,
    };
    expect(
      await t.client.putRecord(
        t.keys.settingsShown,
        settingsShownSchema.parse({ branding: false, languages: false, staff: false }),
        null,
      ),
    ).not.toBe('moved');
    const was = await t.read();

    const settings = await t.put({
      config: { ...was.config, name: 'Renamed', languages: ['en'], defaultLanguage: 'en' },
      version: was.version,
    });
    const picture = await t.putPicture('logo', { picture: image(9), version: null });
    const copied = await t.putPicture('logo', {
      from,
      version: configDocSchema.parse(picture.json()).pictures.logo!.version,
    });

    expect(settings.statusCode).toBe(200);
    expect(picture.statusCode).toBe(200);
    expect(copied.statusCode).toBe(200);
    expect(configDocSchema.parse(copied.json()).pictures.logo?.version).toBe(from.version);
    expect((await t.read()).config.name).toBe('Renamed');
  });

  it('writes one entry a save: the operator, the client, the settings before and after; a refused one is logged refused', async () => {
    const recorded = recordingActivity();
    const t = await setup({ activity: recorded.client });
    const { was, config } = await withNew(t);
    const start = recorded.entries.length;

    await t.put({ config: { ...config, name: '' }, version: was.version });
    const refused = recorded.entries.slice(start);
    await t.put({ config, version: was.version });
    const saved = recorded.entries.slice(start + refused.length);

    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({ action: 'client.settings', memo: { outcome: 'refused' } });
    expect(refused[0]?.memo).not.toHaveProperty('after');
    expect(saved).toHaveLength(1);
    expect(saved[0]?.actorId).toMatch(/^operator\./);
    expect(saved[0]).toMatchObject({
      action: 'client.settings',
      clientId: t.id,
      targetId: 'config',
      memo: { outcome: 'saved', before: was.config, after: config },
    });
  });

  it('saves the first settings of a client that has none, over no version, and logs them with no settings before', async () => {
    const recorded = recordingActivity();
    const t = await setup({ activity: recorded.client });
    const id = await seedTenant(t.client, 'bare-co');
    const { config } = await t.read();

    const saved = await t.put({ config, version: null }, 'bare-co');

    expect(saved.statusCode).toBe(200);
    expect(configDocSchema.parse(saved.json()).config).toEqual(config);
    expect(await t.read('bare-co')).toEqual(saved.json());
    const entry = recorded.entries.find((one) => one.clientId === id);
    expect(entry?.memo).toMatchObject({ outcome: 'saved', before: null, after: config });
  });
});

/** An uploaded icon: a PNG `side` pixels square, as the browser makes it, a data URL. */
const upload = (side: number) =>
  `data:image/png;base64,${Buffer.from(
    pngOf(drawIcon({ name: 'Bee', code: 'bee', colour: '#b5472a' }, side), (raw) =>
      deflateSync(raw),
    ),
  ).toString('base64')}`;
const image = (bytes: number, fill = 1) =>
  `data:image/png;base64,${Buffer.alloc(bytes, fill).toString('base64')}`;

describe('credo’s operator saves a client’s pictures', () => {
  it('saves a logo and then removes it: the company is served it at its settings and its address, then none', async () => {
    const t = await setup();

    const saved = await t.putPicture('logo', { picture: image(7, 3), version: null });

    expect(saved.statusCode).toBe(200);
    const doc = configDocSchema.parse(saved.json());
    const logo = doc.pictures.logo!;
    expect(logo.version).toMatch(/^[0-9a-f]{64}$/);
    const served = (await t.app.inject({ method: 'GET', url: '/api/config' })).json<ConfigDoc>();
    expect(served).toEqual(doc);
    const fetched = await t.app.inject({ method: 'GET', url: logo.address });
    expect(fetched.rawPayload.equals(Buffer.alloc(7, 3))).toBe(true);

    const removed = await t.putPicture('logo', { picture: null, version: logo.version });

    expect(removed.statusCode).toBe(200);
    expect(configDocSchema.parse(removed.json()).pictures.logo).toBeNull();
    expect((await t.app.inject({ method: 'GET', url: logo.address })).statusCode).toBe(404);
  });

  it('saves the phone icon with its small size; refuses a picture over the bound, one that is not an image, a small size beside a removal (400) and an unknown kind (404), writing nothing', async () => {
    const t = await setup();
    const before = await t.records();

    const phone = await t.putPicture('app-icon', {
      picture: upload(512),
      small: upload(192),
      version: null,
    });
    expect(phone.statusCode).toBe(200);
    const afterPhone = await t.records();
    expect(afterPhone.length).toBe(before.length + 1);

    for (const [kind, body] of [
      ['logo', { picture: image(MAX_LOGO_BYTES + 1), version: null }],
      ['logo', { picture: 'data:text/plain;base64,aGk=', version: null }],
      ['logo', { picture: image(10), version: 'v1' }],
      ['tab-icon', { picture: upload(128), version: null }],
      ['app-icon', { picture: upload(512), version: null, small: upload(512) }],
      ['logo', { picture: null, version: null, small: upload(192) }],
      ['logo', { nonsense: true }],
    ] as const) {
      expect((await t.putPicture(kind, body)).statusCode, kind).toBe(400);
    }
    expect((await t.putPicture('banner', { picture: image(10), version: null })).statusCode).toBe(
      404,
    );
    expect(await t.records()).toEqual(afterPhone);
  });

  it('is a 409 holding the settings now for a picture that moved, and writes nothing', async () => {
    const t = await setup();
    const first = await t.putPicture('logo', { picture: image(7), version: null });
    const logo = configDocSchema.parse(first.json()).pictures.logo!;
    const before = await t.records();

    const stale = await t.putPicture('logo', { picture: image(9), version: null });
    const staleRemoval = await t.putPicture('logo', { picture: null, version: 'a'.repeat(64) });

    for (const refused of [stale, staleRemoval]) {
      expect(refused.statusCode).toBe(409);
      expect(conflictReplySchema.parse(refused.json()).current?.pictures.logo?.version).toBe(
        logo.version,
      );
    }
    expect(await t.records()).toEqual(before);
  });

  it('is a 404 for a client whose settings are not stored, after the picture is written', async () => {
    const t = await setup();
    await seedTenant(t.client, 'bare-co');

    expect(
      (await t.putPicture('logo', { picture: image(7), version: null }, 'bare-co')).statusCode,
    ).toBe(404);
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code, a 404 for an unknown client, a 409 while it moves, before the body is read', async () => {
    const t = await setup();
    const body = { picture: image(7), version: null };
    const before = await t.records();

    for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
      expect((await t.putPicture('logo', body, t.code, headers)).statusCode).toBe(401);
    }
    expect((await t.putPicture('logo', body, 'Not A Code')).statusCode).toBe(400);
    expect((await t.putPicture('logo', body, 'nobody-here')).statusCode).toBe(404);
    expect(await t.records()).toEqual(before);
    const line = await t.client.getRecord(recordKeys.client(t.code));
    await t.client.putRecord(
      recordKeys.client(t.code),
      { ...(line?.data as object), move: { form: 'copying', to: 'zz', markedAt: 1 } },
      line?.tag ?? null,
    );
    expect((await t.putPicture('logo', { nonsense: true })).statusCode).toBe(409);
  });

  it('writes one entry a picture: the operator, the client, the picture’s kind as its record, no bytes; a refused one is logged refused', async () => {
    const recorded = recordingActivity();
    const t = await setup({ activity: recorded.client });
    const start = recorded.entries.length;

    await t.putPicture('logo', { picture: 'not a data url', version: null });
    const refused = recorded.entries.slice(start);
    await t.putPicture('logo', { picture: image(7), version: null });
    const saved = recorded.entries.slice(start + refused.length);

    expect(refused).toHaveLength(1);
    expect(refused[0]).toMatchObject({
      action: 'client.picture',
      targetId: 'logo',
      memo: { outcome: 'refused' },
    });
    expect(saved).toHaveLength(1);
    expect(saved[0]?.actorId).toMatch(/^operator\./);
    expect(saved[0]).toMatchObject({
      action: 'client.picture',
      clientId: t.id,
      targetId: 'logo',
      memo: { outcome: 'saved' },
    });
    expect(JSON.stringify(saved[0])).not.toContain(Buffer.alloc(7, 1).toString('base64'));
  });

  describe('a copy of another client’s picture', () => {
    /** A second client holding a logo (and, if asked, a phone icon with its small size), and the copy's body for the logo. */
    async function copyFrom() {
      const recorded = recordingActivity();
      const t = await setup({ activity: recorded.client });
      await t.another('hoa-sen', 'Hoa Sen');
      const source = await t.putPicture('logo', { picture: image(7, 5), version: null }, 'hoa-sen');
      const version = configDocSchema.parse(source.json()).pictures.logo!.version;
      return { t, recorded, version, from: { code: 'hoa-sen', version } };
    }

    it('copies the picture inside credo: the company is served it at the source’s version, the entry names where it came from and holds no bytes', async () => {
      const { t, recorded, version, from } = await copyFrom();
      const start = recorded.entries.length;

      const copied = await t.putPicture('logo', { from, version: null });

      expect(copied.statusCode).toBe(200);
      const doc = configDocSchema.parse(copied.json());
      expect(doc.pictures.logo?.version).toBe(version);
      const fetched = await t.app.inject({ method: 'GET', url: doc.pictures.logo!.address });
      expect(fetched.rawPayload.equals(Buffer.alloc(7, 5))).toBe(true);
      const entry = recorded.entries.slice(start);
      expect(entry).toHaveLength(1);
      expect(entry[0]).toMatchObject({
        action: 'client.picture',
        clientId: t.id,
        targetId: 'logo',
        memo: { outcome: 'saved', after: { from: `/api/pictures/hoa-sen/logo?v=${version}` } },
      });
      expect(JSON.stringify(entry[0])).not.toContain(Buffer.alloc(7, 5).toString('base64'));
    });

    it('copies a phone icon with its small size', async () => {
      const t = await setup();
      await t.another('hoa-sen', 'Hoa Sen');
      const made = await t.putPicture(
        'app-icon',
        { picture: upload(512), small: upload(192), version: null },
        'hoa-sen',
      );
      const version = configDocSchema.parse(made.json()).pictures['app-icon']!.version;

      const copied = await t.putPicture('app-icon', {
        from: { code: 'hoa-sen', version },
        version: null,
      });

      expect(copied.statusCode).toBe(200);
      const address = configDocSchema.parse(copied.json()).pictures['app-icon']!.address;
      const small = await t.app.inject({ method: 'GET', url: `${address}&size=192` });
      const big = await t.app.inject({ method: 'GET', url: address });
      expect(small.statusCode).toBe(200);
      expect(small.rawPayload.equals(big.rawPayload)).toBe(false);
    });

    it('is a 400 for a source that is no client, moves, holds no picture of the kind or holds it at another version, writes nothing and logs each refused', async () => {
      const { t, recorded, from } = await copyFrom();
      const before = await t.records();
      const start = recorded.entries.length;
      const line = await t.client.getRecord(recordKeys.client('hoa-sen'));

      expect(
        (await t.putPicture('logo', { from: { ...from, version: 'b'.repeat(64) }, version: null }))
          .statusCode,
      ).toBe(400);
      expect((await t.putPicture('tab-icon', { from, version: null })).statusCode).toBe(400);
      expect(
        (await t.putPicture('logo', { from: { ...from, code: 'nobody-here' }, version: null }))
          .statusCode,
      ).toBe(400);
      await t.client.putRecord(
        recordKeys.client('hoa-sen'),
        { ...(line?.data as object), move: { form: 'copying', to: 'zz', markedAt: 1 } },
        line?.tag ?? null,
      );
      expect((await t.putPicture('logo', { from, version: null })).statusCode).toBe(400);
      expect(await t.records()).toEqual(before);
      const entries = recorded.entries.slice(start);
      expect(entries).toHaveLength(4);
      for (const entry of entries) {
        expect(entry).toMatchObject({
          action: 'client.picture',
          clientId: t.id,
          memo: { outcome: 'refused' },
        });
        expect(entry.memo).not.toHaveProperty('after');
      }
    });

    it('is a fault, not a 400, when the store fails while the source client is found', async () => {
      let down = false;
      const t = await setup({
        wrap: (client): CStorageClient => ({
          ...client,
          async getRecord(key) {
            if (down && key === recordKeys.client('hoa-sen')) throw new Error('the store is down');
            return await client.getRecord(key);
          },
        }),
      });
      await t.another('hoa-sen', 'Hoa Sen');
      const source = await t.putPicture('logo', { picture: image(7, 5), version: null }, 'hoa-sen');
      const version = configDocSchema.parse(source.json()).pictures.logo!.version;

      down = true;
      const reply = await t.putPicture('logo', {
        from: { code: 'hoa-sen', version },
        version: null,
      });

      expect(reply.statusCode).toBe(500);
    });

    it('is a 404 for an unknown kind, a 409 holding the settings now over a moved tag, and a fault for a stored picture that does not parse', async () => {
      const { t, from } = await copyFrom();
      expect((await t.putPicture('banner', { from, version: null })).statusCode).toBe(404);

      await t.putPicture('logo', { picture: image(9), version: null });
      const stale = await t.putPicture('logo', { from, version: null });
      expect(stale.statusCode).toBe(409);
      expect(conflictReplySchema.parse(stale.json()).current).not.toBeNull();

      const id = await t.another('bad-co', 'Bad');
      await t.client.putRecord(recordKeys.tenant(id).picture('logo'), { nonsense: 1 }, null);
      const bad = await t.client.getRecord(recordKeys.tenant(id).picture('logo'));
      const broken = await t.putPicture('logo', {
        from: { code: 'bad-co', version: bad!.tag },
        version: null,
      });
      expect(broken.statusCode).toBe(500);
    });
  });
});
