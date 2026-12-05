import { clientSettingsRoute, configDocSchema, type ConfigDoc, recordKeys } from '@credo/shared';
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
  const read = async (code = t.code) => configDocSchema.parse((await call(code)).json());
  /** Another company in the same service, with settings of its own. */
  const another = async (code: string, name: string) => {
    const id = await seedTenant(t.client, code);
    await t.client.putRecord(recordKeys.tenant(id).config, startingConfig(name), null);
    return id;
  };
  const records = async () =>
    (await t.client.listRecords('tenant.')).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, call, put, read, another, records };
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
      targetId: t.id,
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
    const entry = recorded.entries.find((one) => one.targetId === id);
    expect(entry?.memo).toMatchObject({ outcome: 'saved', before: null, after: config });
  });
});
