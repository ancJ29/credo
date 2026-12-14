import {
  type CStorageClient,
  NO_SWITCHES,
  staffCopySchema,
  staffSetupDocSchema,
  staffSwitchesReplySchema,
  ULID,
} from '@credo/shared';
import { partOf, putPart } from '../../tests/settings';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newVersion } from '../ids';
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

/** A company with its root signed in, an operator signed in, and the calls to the switches. */
async function setup(options: Options = {}) {
  const t = await staffTenant(cs, options);
  // The operator's routes carry no client's code: the app itself, not the scoped one.
  const op = await joinedOperator({ ...t, app: t.app.app });
  const route = (code = t.code) => `/api/operator/clients/${code}/staff-switches`;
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
  const read = async () => staffSwitchesReplySchema.parse((await call('GET')).json());
  /** Saves the switches named, every other one off, over the tag read unless another is given. */
  const save = async (switches: object, version?: string) =>
    call('PUT', {
      payload: {
        switches: { ...NO_SWITCHES, ...switches },
        version: version ?? (await read()).version,
      },
    });
  const copyVersion = async () => {
    const answer = staffCopySchema.parse((await t.rootCall.get('/api/copies/staff')).json());
    if (!answer.changed) throw new Error('a call with no version is answered whole');
    return answer;
  };
  const records = async () =>
    (await t.client.listRecords(`tenant.${t.id}.`)).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, route, call, read, save, copyVersion, records };
}

describe('credo’s operator reads and saves what a company records of its people', () => {
  it('reads a company as it was made, every item off, with the tag a save writes over', async () => {
    const t = await setup();
    const read = await t.read();
    expect(read).toEqual({ switches: NO_SWITCHES, version: expect.stringMatching(ULID) as string });
  });

  it('saves the switches, reads them back with their tag, and moves the staff copy’s version', async () => {
    const t = await setup();
    const before = await t.copyVersion();

    const saved = await t.save({ avatar: true, birthDate: true });

    expect(saved.statusCode).toBe(200);
    const doc = staffSwitchesReplySchema.parse(saved.json());
    expect(doc.switches).toEqual({ ...NO_SWITCHES, avatar: true, birthDate: true });
    expect(doc.version).toMatch(ULID);
    expect(await t.read()).toEqual(doc);
    expect((await t.copyVersion()).version).not.toBe(before.version);

    // saved again over its own tag, with a key left out read as off
    const again = await t.save({ address: true }, doc.version);
    expect(again.statusCode).toBe(200);
    expect(staffSwitchesReplySchema.parse(again.json()).switches).toEqual({
      ...NO_SWITCHES,
      address: true,
    });
  });

  it('answers 409 with the switches as they are now to a save over an old tag, and stores nothing', async () => {
    const t = await setup();
    const first = staffSwitchesReplySchema.parse((await t.save({ avatar: true })).json());
    const second = staffSwitchesReplySchema.parse(
      (await t.save({ address: true }, first.version)).json(),
    );
    const recordsBefore = await t.records();

    const stale = await t.save({ birthDate: true }, first.version);
    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: unknown }>().current).toEqual(second);
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('answers 409 with the newer switches when the record moves between the read and the write', async () => {
    let moved = false;
    const t = await setup({
      wrap: (client: CStorageClient) => ({
        ...client,
        putRecord: async (key, data, tag) => {
          if (key.endsWith('.settings') && !moved) {
            moved = true;
            const held = await client.getRecord(key);
            const record = { ...NO_SWITCHES, avatar: true };
            const data = {
              ...(held?.data as object),
              'staff-switches': { v: newVersion(), record },
            };
            await client.putRecord(key, data, tag);
          }
          return await client.putRecord(key, data, tag);
        },
      }),
    });

    const answer = await t.save({ address: true });

    expect(answer.statusCode).toBe(409);
    expect(answer.json<{ current: { switches: object } }>().current.switches).toEqual({
      ...NO_SWITCHES,
      avatar: true,
    });
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code or body, a 404 for an unknown client', async () => {
    const t = await setup();
    const recordsBefore = await t.records();
    const asRoot = withAuth(t.root);

    for (const headers of [{}, withAuth('not-a-handle'), asRoot]) {
      expect((await t.call('GET', { headers })).statusCode).toBe(401);
      expect(
        (await t.call('PUT', { headers, payload: { switches: {}, version: null } })).statusCode,
      ).toBe(401);
    }
    expect((await t.call('GET', { code: 'Not A Code' })).statusCode).toBe(400);
    expect((await t.call('GET', { code: 'nobody-here' })).statusCode).toBe(404);
    for (const payload of [
      { switches: { ...NO_SWITCHES, fax: true }, version: newVersion() },
      { switches: { avatar: true }, version: newVersion() },
      { switches: NO_SWITCHES, version: null },
      { switches: NO_SWITCHES, version: 'v1' },
      { switches: NO_SWITCHES, version: '' },
      { switches: NO_SWITCHES },
      { version: newVersion() },
    ]) {
      const refused = await t.call('PUT', { payload });
      expect(refused.statusCode, JSON.stringify(payload)).toBe(400);
    }
    expect(await t.records()).toEqual(recordsBefore);
  });
});

describe('A switches record that does not parse is a fault', () => {
  it('answers 500, naming no key, to the operator and to the company’s root, and never reads it as off', async () => {
    const t = await setup();
    await putPart(t.client, t.id, 'staff-switches', { avatar: 'yes' });

    for (const answer of [await t.call('GET'), await t.rootCall.get('/api/staff-setup')]) {
      expect(answer.statusCode).toBe(500);
      expect(answer.body).not.toContain('staff-switches');
    }
  });
});

describe('The company is served credo’s switches, and its root cannot change them', () => {
  it('serves the setup and the staff copy with the operator’s switches', async () => {
    const t = await setup();
    await t.methods({ email: false });
    await t.save({ avatar: true, startDate: true });

    const served = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    const copy = await t.copyVersion();

    expect(served.setup.fields).toMatchObject({ ...NO_SWITCHES, avatar: true, startDate: true });
    expect(served.setup.fields?.email).toBe(false);
    expect(Object.keys(served).sort()).toEqual(['setup', 'version']);
    expect(copy.data.setup).toEqual(served.setup);
  });

  it('keeps the switches and the sign-in methods whatever the root’s save sends', async () => {
    const t = await setup();
    await t.methods({ qr: false });
    await t.save({ avatar: true });
    const read = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());

    const saved = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: {
        ...read.setup,
        fields: {
          avatar: false,
          personalPhone: true,
          shortName: true,
          idCard: true,
          licence: true,
          birthDate: true,
          startDate: true,
          address: true,
          email: false,
          qr: true,
          passkey: false,
        },
      },
      version: read.version,
    });

    expect(saved.statusCode).toBe(200);
    expect(staffSetupDocSchema.parse(saved.json()).setup.fields).toEqual({
      ...NO_SWITCHES,
      avatar: true,
      email: true,
      qr: false,
      passkey: true,
    });
    expect((await t.read()).switches).toEqual({ ...NO_SWITCHES, avatar: true });
    // the stored setup holds none of them
    expect((await partOf(t.client, t.id, 'staff-setup'))?.record).not.toHaveProperty('fields');
  });
});
