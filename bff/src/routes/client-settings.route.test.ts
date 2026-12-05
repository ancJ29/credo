import {
  clientSettingsRoute,
  configDocSchema,
  type ConfigDoc,
  recordKeys,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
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
async function setup() {
  const t = await staffTenant(cs);
  await t.client.putRecord(t.keys.config, startingConfig('Acme'), null);
  // The operator's routes carry no client's code: the app itself, not the scoped one.
  const op = await joinedOperator({ ...t, app: t.app.app });
  const call = (code = t.code, headers: Record<string, string> = withAuth(op.authId)) =>
    t.app.app.inject({ method: 'GET', url: clientSettingsRoute(code), headers });
  /** Another company in the same service, with settings of its own. */
  const another = async (code: string, name: string) => {
    const id = await seedTenant(t.client, code);
    await t.client.putRecord(recordKeys.tenant(id).config, startingConfig(name), null);
    return id;
  };
  const records = async () =>
    (await t.client.listRecords('tenant.')).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, call, another, records };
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
