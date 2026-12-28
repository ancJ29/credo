import {
  type ClientFlowReply,
  clientFlowReplySchema,
  DEFAULT_LINE,
  type Line,
  recordKeys,
  STARTING_SHOWN,
  ULID,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newVersion } from '../ids';
import { recordingActivity } from '../../tests/audit';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { partOf, putPart } from '../../tests/settings';
import { staffTenant } from '../../tests/staff';
import { withAuth } from '../../tests/tenant';
import { DEMO_OWN_LINE, DEMO_PREPARED_LINE, DEMO_WAREHOUSE_LINE } from '@credo/shared/demo';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

type Options = Parameters<typeof staffTenant>[1];

/** A company with its root signed in, an operator signed in, and the calls to its line of steps. */
async function setup(options: Options = {}) {
  const t = await staffTenant(cs, options);
  const op = await joinedOperator({ ...t, app: t.app.app });
  const call = (
    method: 'GET' | 'PUT',
    { code = t.code, headers = withAuth(op.authId), payload }: Record<string, unknown> = {},
  ) =>
    t.app.app.inject({
      method,
      url: `/api/operator/clients/${code as string}/flow`,
      headers: headers as Record<string, string>,
      payload: payload as object,
    });
  const read = async () => clientFlowReplySchema.parse((await call('GET')).json());
  const save = (flow: unknown, version: string | null) =>
    call('PUT', { payload: { line: flow, version } });
  const records = async () =>
    (await t.client.listRecords(`tenant.${t.id}.`)).records.map((r) => `${r.key}@${r.tag}`).sort();
  return { ...t, op, call, read, save, records };
}

const clone = (line: Line): Line => structuredClone(line);
const look = (vi: string) => ({ word: { vi, en: vi } });

/** Each way a line is refused at its save, with the reason the answer names. */
const REFUSED: [string, unknown, string][] = [
  ['a shape the schema refuses', { steps: 'x' }, 'line.steps'],
  ['a key of credo’s taken by a step', { steps: [{ key: 'left', ...look('a') }] }, 'key at left'],
  [
    'a key used twice',
    {
      steps: [
        { key: 'a', ...look('a') },
        { key: 'a', ...look('b') },
      ],
    },
    'key at a',
  ],
  [
    'goods held from no step it has',
    { steps: [], stock: { hold: 'packed', out: 'delivered' } },
    'hold at packed',
  ],
  [
    'goods out at a step it does not record',
    { steps: [], stock: { hold: null, out: 'left' } },
    'out at left',
  ],
];

describe('credo’s operator reads and saves a company’s line of steps', () => {
  it('reads a company with none saved as the default whole, with no tag', async () => {
    const t = await setup();
    expect(await t.read()).toEqual({ line: DEFAULT_LINE, version: null });
    expect(await partOf(t.client, t.id, 'line')).toBeUndefined();
  });

  it('saves the second config, reads it back with its tag and saves over its own tag again', async () => {
    const t = await setup();

    const saved = await t.save(DEMO_OWN_LINE, null);

    expect(saved.statusCode).toBe(200);
    const doc = clientFlowReplySchema.parse(saved.json());
    expect(doc.line).toEqual(DEMO_OWN_LINE);
    expect(doc.version).toMatch(ULID);
    expect(await t.read()).toEqual(doc);
    expect((await partOf(t.client, t.id, 'line'))?.record).toEqual(DEMO_OWN_LINE);

    const again = await t.save(DEFAULT_LINE, doc.version);
    expect(again.statusCode).toBe(200);
    expect(clientFlowReplySchema.parse(again.json()).line).toEqual(DEFAULT_LINE);
  });

  it('saves a line with a step of its own that keeps stock, and reads it back', async () => {
    const t = await setup();
    const saved = await t.save(DEMO_WAREHOUSE_LINE, null);
    expect(saved.statusCode).toBe(200);
    const doc = clientFlowReplySchema.parse(saved.json());
    expect(doc.line).toEqual(DEMO_WAREHOUSE_LINE);
    expect((await partOf(t.client, t.id, 'line'))?.record).toEqual(DEMO_WAREHOUSE_LINE);
  });

  it.each(REFUSED)(
    'own-statuses#9: refuses %s with its reason, and the last good config stays',
    async (_name, flow, reason) => {
      const t = await setup();
      const good = clientFlowReplySchema.parse((await t.save(DEMO_OWN_LINE, null)).json());
      const recordsBefore = await t.records();

      const refused = await t.save(flow, good.version);

      expect(refused.statusCode).toBe(400);
      expect(refused.json<{ details: string }>().details).toContain(reason);
      expect(await t.read()).toEqual(good);
      expect(await t.records()).toEqual(recordsBefore);
    },
  );

  it('answers 409 with the config as it is now to a save over an old tag, or none where one is kept, and stores nothing', async () => {
    const t = await setup();
    const first = clientFlowReplySchema.parse((await t.save(DEMO_OWN_LINE, null)).json());
    const second = clientFlowReplySchema.parse((await t.save(DEFAULT_LINE, first.version)).json());
    const recordsBefore = await t.records();

    for (const version of [first.version, null]) {
      const stale = await t.save(DEMO_OWN_LINE, version);
      expect(stale.statusCode).toBe(409);
      expect(stale.json<{ current: ClientFlowReply }>().current).toEqual(second);
    }
    const fresh = await setup();
    const early = await fresh.save(DEMO_OWN_LINE, newVersion());
    expect(early.statusCode).toBe(409);
    expect(early.json<{ current: unknown }>().current).toEqual({
      line: DEFAULT_LINE,
      version: null,
    });
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('is a 401 without an operator’s session or with a client root’s, a 400 for a bad code or body, a 404 for an unknown client', async () => {
    const t = await setup();
    const recordsBefore = await t.records();
    for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
      expect((await t.call('GET', { headers })).statusCode).toBe(401);
      expect(
        (await t.call('PUT', { headers, payload: { line: DEFAULT_LINE, version: null } }))
          .statusCode,
      ).toBe(401);
    }
    expect((await t.call('GET', { code: 'Not A Code' })).statusCode).toBe(400);
    expect((await t.call('GET', { code: 'nobody-here' })).statusCode).toBe(404);
    for (const payload of [
      { line: DEFAULT_LINE, version: 'v1' },
      { line: DEFAULT_LINE },
      { version: null },
      { line: DEFAULT_LINE, version: null, more: 1 },
    ]) {
      expect((await t.call('PUT', { payload })).statusCode, JSON.stringify(payload)).toBe(400);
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
    expect((await t.call('PUT', { payload: { nonsense: true } })).statusCode).toBe(409);
    expect(await t.records()).toEqual(recordsBefore);
  });

  it('logs each save with the config before and after, and a refused one as refused with none', async () => {
    const { entries, client: activity } = recordingActivity();
    const t = await setup({ activity });
    entries.length = 0;

    const first = clientFlowReplySchema.parse((await t.save(DEMO_OWN_LINE, null)).json());
    await t.save(DEFAULT_LINE, first.version);
    await t.save(DEFAULT_LINE, newVersion());

    const saves = entries.filter((entry) => entry.action === 'client.flow');
    expect(saves.map((entry) => entry.memo)).toMatchObject([
      { outcome: 'saved', before: DEFAULT_LINE, after: DEMO_OWN_LINE },
      { outcome: 'saved', before: DEMO_OWN_LINE, after: DEFAULT_LINE },
      { outcome: 'refused', before: null },
    ]);
    expect(saves[0]).toMatchObject({ clientId: t.id, targetId: t.id });
  });
});

describe('A stored config that does not read is a fault, one the check refuses is read as it is held', () => {
  it('answers 500 to the operator, naming the part, for a part that does not parse, and never reads it as the default', async () => {
    const t = await setup();
    for (const bad of ['broken', { steps: 'x' }]) {
      await putPart(t.client, t.id, 'line', bad);
      expect((await t.call('GET')).statusCode).toBe(500);
    }
  });

  it('own-statuses#9: gives a held config that the check refuses as it is with its problem, and a save over it lands', async () => {
    const t = await setup();
    const refused = {
      steps: [],
      stock: { hold: null, out: 'left' },
      later: 'a field a later version adds',
    };
    const v = await putPart(t.client, t.id, 'line', refused);

    const held = await t.call('GET');

    expect(held.statusCode).toBe(200);
    expect(held.json()).toEqual({
      line: refused,
      version: v,
      problem: 'out at left',
    });
    const mended = await t.save(DEMO_OWN_LINE, v);
    expect(mended.statusCode).toBe(200);
    expect((await t.read()).line).toEqual(DEMO_OWN_LINE);
  });

  it('own-statuses#9: reads a stored config with a field this version does not know as it is held, with no problem; a save must leave the field out, and the stored config then has none', async () => {
    const t = await setup();
    const later = { ...clone(DEFAULT_LINE), later: 'a field a later version adds' };
    const v = await putPart(t.client, t.id, 'line', later);

    const held = await t.call('GET');

    expect(held.json()).toEqual({ line: later, version: v });
    expect((await t.save(later, v)).statusCode).toBe(400);
    const saved = await t.save(DEFAULT_LINE, v);
    expect(saved.statusCode).toBe(200);
    expect((await partOf(t.client, t.id, 'line'))?.record).toEqual(DEFAULT_LINE);
  });
});

describe('The company’s root reads and saves its own line of steps', () => {
  const ROUTE = '/api/flow-setup';
  const rootRead = async (t: Awaited<ReturnType<typeof setup>>) =>
    clientFlowReplySchema.parse((await t.rootCall.get(ROUTE)).json());
  const rootSave = (t: Awaited<ReturnType<typeof setup>>, flow: unknown, version: string | null) =>
    t.rootCall.send('PUT', ROUTE, { line: flow, version });

  it('status-colors#S3: a step’s colour and button word saved by the root read back for the root and for the operator, and a colour outside the list or an empty word is refused', async () => {
    const t = await setup();
    const named = clone(DEMO_PREPARED_LINE);
    named.confirmed = {
      ...named.confirmed!,
      colour: 'hue-9',
      act: { vi: 'Chốt đơn', en: 'Lock it' },
    };
    const saved = await rootSave(t, named, null);
    expect(saved.statusCode).toBe(200);
    const doc = clientFlowReplySchema.parse(saved.json());
    expect(doc.line).toEqual(named);
    expect(await rootRead(t)).toEqual(doc);
    expect(await t.read()).toEqual(doc);
    for (const wrong of [{ colour: '#ff0000' }, { act: { vi: 'Chốt đơn', en: '' } }]) {
      const odd = { ...named, confirmed: { ...named.confirmed, ...wrong } };
      expect((await rootSave(t, odd, doc.version)).statusCode).toBe(400);
      expect((await t.save(odd, doc.version)).statusCode).toBe(400);
    }
    expect((await rootRead(t)).line).toEqual(named);
  });

  it('flow-editor#9: reads the default whole, saves a config, reads it back, and the copy list-fields is another version', async () => {
    const t = await setup();
    expect(await rootRead(t)).toEqual({ line: DEFAULT_LINE, version: null });
    const copyOf = async () =>
      (await t.rootCall.get('/api/copies/list-fields')).json<{
        version: string;
        data: { line?: Line };
      }>();
    const before = await copyOf();

    const saved = await rootSave(t, DEMO_OWN_LINE, null);

    expect(saved.statusCode).toBe(200);
    const doc = clientFlowReplySchema.parse(saved.json());
    expect(doc.line).toEqual(DEMO_OWN_LINE);
    expect(doc.version).toMatch(ULID);
    expect(await rootRead(t)).toEqual(doc);
    expect((await partOf(t.client, t.id, 'line'))?.record).toEqual(DEMO_OWN_LINE);
    // the operator reads the same
    expect(await t.read()).toEqual(doc);
    const again = await rootSave(t, DEFAULT_LINE, doc.version);
    expect(again.statusCode).toBe(200);
    const copy = await copyOf();
    expect(copy.data.line).toEqual(DEFAULT_LINE);
    expect(copy.version).not.toBe(before.version);
    expect(copy.version).not.toBe(doc.version);
  });

  it('flow-editor#9: is the root’s alone, a clerk is refused, 403, and nothing is written', async () => {
    const t = await setup();
    const clerk = await t.staff('CLERK', {
      own: { 'staff.canView': true, 'orders.canView': true, 'orders.canEdit': true },
    });
    expect((await clerk.call.get(ROUTE)).statusCode).toBe(403);
    const sent = await clerk.call.send('PUT', ROUTE, {
      line: DEMO_OWN_LINE,
      version: null,
    });
    expect(sent.statusCode).toBe(403);
    expect(await rootRead(t)).toEqual({ line: DEFAULT_LINE, version: null });
    expect(await partOf(t.client, t.id, 'line')).toBeUndefined();
  });

  it('refuses the root’s save while the section Statuses and rules is closed, 403, and the operator’s still saves', async () => {
    const t = await setup();
    await putPart(t.client, t.id, 'settings-shown', { ...STARTING_SHOWN });
    const recordsBefore = await t.records();
    const refused = await rootSave(t, DEMO_OWN_LINE, null);
    expect(refused.statusCode).toBe(403);
    expect(await t.records()).toEqual(recordsBefore);
    // Reading stays open, and credo's own door never asks the ticks.
    expect((await t.rootCall.get(ROUTE)).statusCode).toBe(200);
    expect((await t.save(DEMO_OWN_LINE, null)).statusCode).toBe(200);
    await putPart(t.client, t.id, 'settings-shown', { ...STARTING_SHOWN, flow: true });
    const doc = await t.read();
    expect((await rootSave(t, DEFAULT_LINE, doc.version)).statusCode).toBe(200);
  });

  it.each(REFUSED)(
    'flow-editor#9: refuses %s with its reason, 400, and the last good config stays',
    async (_name, flow, reason) => {
      const t = await setup();
      const good = clientFlowReplySchema.parse((await rootSave(t, DEMO_OWN_LINE, null)).json());
      const recordsBefore = await t.records();

      const refused = await rootSave(t, flow, good.version);

      expect(refused.statusCode).toBe(400);
      expect(refused.json<{ details: string }>().details).toContain(reason);
      expect(await rootRead(t)).toEqual(good);
      expect(await t.records()).toEqual(recordsBefore);
    },
  );

  it('flow-editor#9: refuses a body of another shape, 400', async () => {
    const t = await setup();
    for (const payload of [
      { line: DEFAULT_LINE, version: 'v1' },
      { line: DEFAULT_LINE },
      { line: DEFAULT_LINE, version: null, more: 1 },
    ]) {
      expect((await t.rootCall.send('PUT', ROUTE, payload)).statusCode).toBe(400);
    }
    expect(await partOf(t.client, t.id, 'line')).toBeUndefined();
  });

  it('flow-editor#9: reads a stored config the check refuses as it is held with its reason, and a save over it lands', async () => {
    const t = await setup();
    const refused = {
      steps: [],
      stock: { hold: null, out: 'left' },
      later: 'a field a later version adds',
    };
    const v = await putPart(t.client, t.id, 'line', refused);

    const held = await t.rootCall.get(ROUTE);

    expect(held.json()).toEqual({
      line: refused,
      version: v,
      problem: 'out at left',
    });
    expect((await rootSave(t, DEMO_OWN_LINE, v)).statusCode).toBe(200);
    expect((await rootRead(t)).line).toEqual(DEMO_OWN_LINE);
  });

  it('flow-editor#9: logs each save with the config before and after, and a refused one as refused', async () => {
    const { entries, client: activity } = recordingActivity();
    const t = await setup({ activity });
    entries.length = 0;

    const first = clientFlowReplySchema.parse((await rootSave(t, DEMO_OWN_LINE, null)).json());
    await rootSave(t, DEFAULT_LINE, newVersion());
    await rootSave(t, DEFAULT_LINE, first.version);

    const saves = entries.filter((entry) => entry.action === 'flow.setup');
    expect(saves.map((entry) => entry.memo)).toMatchObject([
      { outcome: 'saved', before: DEFAULT_LINE, after: DEMO_OWN_LINE },
      { outcome: 'refused', before: null },
      { outcome: 'saved', before: DEMO_OWN_LINE, after: DEFAULT_LINE },
    ]);
    expect(saves[0]).toMatchObject({ clientId: t.id });
  });

  it('flow-editor#10: answers 409 with the config now to a root over the operator’s newer save, and the operator over the root’s, and writes nothing', async () => {
    const t = await setup();
    const first = clientFlowReplySchema.parse((await rootSave(t, DEMO_OWN_LINE, null)).json());
    const theirs = clientFlowReplySchema.parse((await t.save(DEFAULT_LINE, first.version)).json());
    const recordsBefore = await t.records();

    const stale = await rootSave(t, DEMO_OWN_LINE, first.version);

    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: ClientFlowReply }>().current).toEqual(theirs);
    expect(await t.records()).toEqual(recordsBefore);

    const mine = clientFlowReplySchema.parse(
      (await rootSave(t, DEMO_OWN_LINE, theirs.version)).json(),
    );
    const late = await t.save(DEFAULT_LINE, theirs.version);
    expect(late.statusCode).toBe(409);
    expect(late.json<{ current: ClientFlowReply }>().current).toEqual(mine);
    expect(await rootRead(t)).toEqual(mine);
    const none = await (
      await setup()
    ).rootCall.send('PUT', ROUTE, {
      line: DEMO_OWN_LINE,
      version: newVersion(),
    });
    expect(none.statusCode).toBe(409);
  });

  it('flow-editor#10: answers 409 when the part moves between the read and the write, holding the config then', async () => {
    const t = await setup();
    const first = clientFlowReplySchema.parse((await rootSave(t, DEMO_OWN_LINE, null)).json());
    const real = t.client.putRecord.bind(t.client);
    let raced = false;
    t.client.putRecord = async (...args: Parameters<typeof real>) => {
      if (!raced && String(args[0]).includes('settings')) {
        raced = true;
        await putPart(t.client, t.id, 'line', DEFAULT_LINE);
      }
      return await real(...args);
    };
    const lost = await rootSave(t, DEFAULT_LINE, first.version);
    expect(raced).toBe(true);
    expect(lost.statusCode).toBe(409);
  });
});
