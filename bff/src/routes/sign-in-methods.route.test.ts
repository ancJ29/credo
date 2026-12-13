import {
  type CStorageClient,
  clientSignInMethodsReplySchema,
  recordKeys,
  staffCopySchema,
  ULID,
} from '@credo/shared';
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

/** A company with its root signed in, an operator signed in, and the calls to the methods. */
async function setup(options: Options = {}) {
  const t = await staffTenant(cs, options);
  // The operator's routes carry no client's code: the app itself, not the scoped one.
  const op = await joinedOperator({ ...t, app: t.app.app });
  const route = (code = t.code) => `/api/operator/clients/${code}/sign-in-methods`;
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
  const read = async () => clientSignInMethodsReplySchema.parse((await call('GET')).json());
  const save = (methods: object, version: string | null) =>
    call('PUT', { payload: { methods, version } });
  const copyVersion = async () => {
    const answer = staffCopySchema.parse((await t.rootCall.get('/api/copies/staff')).json());
    if (!answer.changed) throw new Error('a call with no version is answered whole');
    return answer;
  };
  const records = async () =>
    (await t.client.listRecords(`tenant.${t.id}.`)).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, route, call, read, save, copyVersion, records };
}

const CODE_ONLY = { code: true, email: false, qr: false, passkey: false };
const ALL_ON = { code: true, email: true, qr: true, passkey: true };

describe('credo’s operator reads and saves how a company’s people sign in', () => {
  it('reads a company with no record as its stored setup left it, code on, with no tag', async () => {
    const t = await setup();
    expect(await t.read()).toEqual({ methods: ALL_ON, version: null });

    await t.client.putRecord(
      t.keys.staffSetup,
      {
        departments: [],
        positions: [],
        fields: { personalPhone: false, avatar: false, email: false, qr: true, passkey: false },
        extra: {},
      },
      null,
    );

    expect(await t.read()).toEqual({
      methods: { code: true, email: false, qr: true, passkey: false },
      version: null,
    });
    // nothing was migrated: the record is still not there
    expect(await t.client.getRecord(t.keys.signInMethods)).toBeNull();
  });

  it('saves the methods, reads them back with their tag, and moves the staff copy’s version', async () => {
    const t = await setup();
    const before = await t.copyVersion();

    const saved = await t.save(CODE_ONLY, null);

    expect(saved.statusCode).toBe(200);
    const doc = clientSignInMethodsReplySchema.parse(saved.json());
    expect(doc.methods).toEqual(CODE_ONLY);
    expect(doc.version).toMatch(ULID);
    expect(await t.read()).toEqual(doc);
    expect((await t.copyVersion()).version).not.toBe(before.version);

    // saved again over its own tag, code + password off while another stays on
    const again = await t.save({ ...CODE_ONLY, code: false, passkey: true }, doc.version);
    expect(again.statusCode).toBe(200);
    expect(clientSignInMethodsReplySchema.parse(again.json()).methods).toEqual({
      code: false,
      email: false,
      qr: false,
      passkey: true,
    });
  });

  it('answers 409 with the methods as they are now to a save over an old tag, or none where one is kept, and stores nothing', async () => {
    const t = await setup();
    const first = clientSignInMethodsReplySchema.parse((await t.save(CODE_ONLY, null)).json());
    const second = clientSignInMethodsReplySchema.parse(
      (await t.save(ALL_ON, first.version)).json(),
    );
    const recordsBefore = await t.records();

    for (const version of [first.version, null]) {
      const stale = await t.save({ ...CODE_ONLY, qr: true }, version);
      expect(stale.statusCode).toBe(409);
      expect(stale.json<{ current: unknown }>().current).toEqual(second);
    }
    // a tag for a company that never saved one
    const fresh = await setup();
    const early = await fresh.save(CODE_ONLY, newVersion());
    expect(early.statusCode).toBe(409);
    expect(early.json<{ current: unknown }>().current).toEqual({ methods: ALL_ON, version: null });
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('answers 409 with the newer methods when the record moves between the read and the write', async () => {
    let moved = false;
    const t = await setup({
      wrap: (client: CStorageClient) => ({
        ...client,
        putRecord: async (key, data, tag) => {
          if (key.endsWith('.signin-methods') && !moved) {
            moved = true;
            await client.putRecord(key, CODE_ONLY, null);
          }
          return await client.putRecord(key, data, tag);
        },
      }),
    });

    const answer = await t.save(ALL_ON, null);

    expect(answer.statusCode).toBe(409);
    expect(answer.json<{ current: { methods: object } }>().current.methods).toEqual(CODE_ONLY);
  });

  it('refuses a save with none ticked as a 400 naming the methods, and writes nothing', async () => {
    const t = await setup();
    const recordsBefore = await t.records();

    const refused = await t.save({ code: false, email: false, qr: false, passkey: false }, null);

    expect(refused.statusCode).toBe(400);
    expect(refused.body).toContain('methods');
    expect(await t.records()).toEqual(recordsBefore);
    expect(await t.client.getRecord(t.keys.signInMethods)).toBeNull();
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code or body, a 404 for an unknown client', async () => {
    const t = await setup();
    const recordsBefore = await t.records();
    const asRoot = withAuth(t.root);

    for (const headers of [{}, withAuth('not-a-handle'), asRoot]) {
      expect((await t.call('GET', { headers })).statusCode).toBe(401);
      expect(
        (await t.call('PUT', { headers, payload: { methods: ALL_ON, version: null } })).statusCode,
      ).toBe(401);
    }
    expect((await t.call('GET', { code: 'Not A Code' })).statusCode).toBe(400);
    expect((await t.call('GET', { code: 'nobody-here' })).statusCode).toBe(404);
    for (const payload of [
      { methods: { ...ALL_ON, fax: true }, version: null },
      { methods: { code: true }, version: null },
      { methods: ALL_ON, version: 'v1' },
      { methods: ALL_ON, version: '' },
      { methods: ALL_ON },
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
    expect((await t.save(ALL_ON, null)).statusCode).toBe(409);
    expect((await t.call('PUT', { payload: { nonsense: true } })).statusCode).toBe(409);
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('logs each save with the methods before and after, and a refused one as refused with no methods', async () => {
    const { entries, client: activity } = recordingActivity();
    const t = await setup({ activity });
    entries.length = 0;

    const first = clientSignInMethodsReplySchema.parse((await t.save(CODE_ONLY, null)).json());
    await t.save({ code: false, email: false, qr: true, passkey: false }, first.version);
    await t.save({ code: false, email: false, qr: false, passkey: false }, null);
    await t.save(ALL_ON, newVersion());

    const saves = entries.filter((entry) => entry.action === 'client.signInMethods');
    expect(saves.map((entry) => entry.memo)).toMatchObject([
      { outcome: 'saved', before: ALL_ON, after: CODE_ONLY },
      {
        outcome: 'saved',
        before: CODE_ONLY,
        after: { code: false, email: false, qr: true, passkey: false },
      },
      { outcome: 'refused', before: null },
      { outcome: 'refused', before: null },
    ]);
    expect(saves[0]).toMatchObject({ clientId: t.id, targetId: t.id });
  });
});

describe('An operator’s change reads as the system', () => {
  it('logs a save, saved and refused alike, as `system`, with the operator who made it as its actor', async () => {
    const { entries, client: activity } = recordingActivity();
    const t = await setup({ activity });
    entries.length = 0;

    await t.save(CODE_ONLY, null);
    await t.save(ALL_ON, newVersion());

    const saves = entries.filter((entry) => entry.action === 'client.signInMethods');
    expect(saves.map((entry) => entry.memo.outcome)).toEqual(['saved', 'refused']);
    for (const entry of saves) {
      expect(entry.actorId).toBe(`operator.${t.op.id}`);
      expect(entry.memo.by).toBe('system');
      expect(entry.memo.by).not.toBe(t.op.name);
    }
  });
});

describe('A methods record that does not parse is a fault', () => {
  it('answers 500, naming no key, to the operator and to the company’s root, and never reads it as on', async () => {
    const t = await setup();
    await t.client.putRecord(t.keys.signInMethods, { code: 'yes' }, null);

    for (const answer of [await t.call('GET'), await t.rootCall.get('/api/staff-setup')]) {
      expect(answer.statusCode).toBe(500);
      expect(answer.body).not.toContain('signin-methods');
    }
  });
});
