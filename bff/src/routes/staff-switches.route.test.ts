import {
  type CStorageClient,
  staffCopySchema,
  staffSetupDocSchema,
  staffSwitchesReplySchema,
  ULID,
} from '@credo/shared';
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
  const save = (switches: object, version: string | null) =>
    call('PUT', { payload: { switches, version } });
  const copyVersion = async () => {
    const answer = staffCopySchema.parse((await t.rootCall.get('/api/copies/staff')).json());
    if (!answer.changed) throw new Error('a call with no version is answered whole');
    return answer;
  };
  const records = async () =>
    (await t.client.listRecords(`tenant.${t.id}.`)).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, route, call, read, save, copyVersion, records };
}

const ALL_OFF = {
  avatar: false,
  personalPhone: false,
  shortName: false,
  idCard: false,
  licence: false,
  birthDate: false,
  startDate: false,
  address: false,
};

describe('credo’s operator reads and saves what a company records of its people', () => {
  it('reads a company never set as its stored setup left it, the old photo as the avatar, with no tag', async () => {
    const t = await setup();
    expect(await t.read()).toEqual({ switches: ALL_OFF, version: null });

    await t.client.putRecord(
      t.keys.staffSetup,
      {
        departments: [],
        positions: [],
        fields: { personalPhone: true, photo: true, address: true },
        extra: {},
      },
      null,
    );

    expect(await t.read()).toEqual({
      switches: { ...ALL_OFF, avatar: true, personalPhone: true, address: true },
      version: null,
    });
    // nothing was migrated: the record is still not there
    expect(await t.client.getRecord(t.keys.staffSwitches)).toBeNull();
  });

  it('saves the switches, reads them back with their tag, and moves the staff copy’s version', async () => {
    const t = await setup();
    const before = await t.copyVersion();

    const saved = await t.save({ avatar: true, birthDate: true }, null);

    expect(saved.statusCode).toBe(200);
    const doc = staffSwitchesReplySchema.parse(saved.json());
    expect(doc.switches).toEqual({ ...ALL_OFF, avatar: true, birthDate: true });
    expect(doc.version).toMatch(ULID);
    expect(await t.read()).toEqual(doc);
    expect((await t.copyVersion()).version).not.toBe(before.version);

    // saved again over its own tag, with a key left out read as off
    const again = await t.save({ address: true }, doc.version);
    expect(again.statusCode).toBe(200);
    expect(staffSwitchesReplySchema.parse(again.json()).switches).toEqual({
      ...ALL_OFF,
      address: true,
    });
  });

  it('answers 409 with the switches as they are now to a save over an old tag, or none where one is kept, and stores nothing', async () => {
    const t = await setup();
    const first = staffSwitchesReplySchema.parse((await t.save({ avatar: true }, null)).json());
    const second = staffSwitchesReplySchema.parse(
      (await t.save({ address: true }, first.version)).json(),
    );
    const recordsBefore = await t.records();

    for (const version of [first.version, null]) {
      const stale = await t.save({ birthDate: true }, version);
      expect(stale.statusCode).toBe(409);
      expect(stale.json<{ current: unknown }>().current).toEqual(second);
    }
    // a tag for a company that never saved one
    const fresh = await setup();
    const early = await fresh.save({ avatar: true }, newVersion());
    expect(early.statusCode).toBe(409);
    expect(early.json<{ current: unknown }>().current).toEqual({
      switches: ALL_OFF,
      version: null,
    });
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('answers 409 with the newer switches when the record moves between the read and the write', async () => {
    let moved = false;
    const t = await setup({
      wrap: (client: CStorageClient) => ({
        ...client,
        putRecord: async (key, data, tag) => {
          if (key.endsWith('.staff-switches') && !moved) {
            moved = true;
            await client.putRecord(key, { avatar: true }, null);
          }
          return await client.putRecord(key, data, tag);
        },
      }),
    });

    const answer = await t.save({ address: true }, null);

    expect(answer.statusCode).toBe(409);
    expect(answer.json<{ current: { switches: object } }>().current.switches).toEqual({
      ...ALL_OFF,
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
      { switches: { fax: true }, version: null },
      { switches: {}, version: 'v1' },
      { switches: {}, version: '' },
      { switches: {} },
      { version: null },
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
    await t.client.putRecord(t.keys.staffSwitches, { avatar: 'yes' }, null);

    for (const answer of [await t.call('GET'), await t.rootCall.get('/api/staff-setup')]) {
      expect(answer.statusCode).toBe(500);
      expect(answer.body).not.toContain('staff-switches');
    }
  });
});

describe('The company is served credo’s switches, and its root cannot change them', () => {
  it('serves the setup and the staff copy with the operator’s switches over the setup’s own', async () => {
    const t = await setup();
    await t.methods({ email: false });
    await t.save({ avatar: true, startDate: true }, null);

    const served = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    const copy = await t.copyVersion();

    expect(served.setup.fields).toMatchObject({ ...ALL_OFF, avatar: true, startDate: true });
    expect(served.setup.fields?.email).toBe(false);
    expect(Object.keys(served).sort()).toEqual(['setup', 'version']);
    expect(copy.data.setup).toEqual(served.setup);
  });

  it('keeps the switches and the sign-in methods whatever the root’s save sends', async () => {
    const t = await setup();
    await t.save({ avatar: true }, null);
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
          qr: true,
        },
      },
      version: read.version,
    });

    expect(saved.statusCode).toBe(200);
    const fields = staffSetupDocSchema.parse(saved.json()).setup.fields;
    expect(fields).toMatchObject({ ...ALL_OFF, avatar: true });
    expect(fields).not.toHaveProperty('qr');
    expect((await t.read()).switches).toEqual({ ...ALL_OFF, avatar: true });
    // and it is the stored setup's own switches that the save wrote: off
    const stored = await t.client.getRecord(t.keys.staffSetup);
    expect(stored?.data).toMatchObject({ fields: ALL_OFF });
    expect(stored?.data).not.toHaveProperty('fields.qr');
  });
});
