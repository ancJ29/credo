import {
  clientDeliverySetupRoute,
  clientOrderSetupRoute,
  documentSetupDocSchema,
  NO_DOCUMENT_SETUPS,
  STARTING_SHOWN,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { recordingActivity } from '../../tests/audit';
import { partOf, putPart } from '../../tests/settings';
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

/** The two kinds, each the same: its root's route, its part, its other, its default and its act. */
const KINDS = [
  {
    kind: 'orders',
    route: '/api/order-setup',
    part: 'order-setup',
    other: 'delivery-setup',
    otherRoute: '/api/delivery-setup',
    act: 'order.setup',
    clientRoute: clientOrderSetupRoute,
    clientAct: 'client.orderSetup',
  },
  {
    kind: 'deliveries',
    route: '/api/delivery-setup',
    part: 'delivery-setup',
    other: 'order-setup',
    otherRoute: '/api/order-setup',
    act: 'delivery.setup',
    clientRoute: clientDeliverySetupRoute,
    clientAct: 'client.deliverySetup',
  },
] as const;
type Under = (typeof KINDS)[number];

const numbering = (prefix: string, digits: number) => ({
  setup: { numbering: { prefix, digits } },
});

async function tenant({ route }: Under) {
  const t = await staffTenant(cs);
  const read = async (at = route) =>
    documentSetupDocSchema.parse((await t.rootCall.get(at)).json());
  const save = (prefix: string, digits: number, version: string, at = route) =>
    t.rootCall.send('PUT', at, { ...numbering(prefix, digits), version });
  return { ...t, read, save };
}

describe.each(KINDS)(
  'The root keeps the code format of $kind in a part of the settings record of its own',
  (under) => {
    const { route, part, other, otherRoute, kind } = under;
    const NONE = { setup: NO_DOCUMENT_SETUPS[kind], version: '' };

    it('reads the default and no version before any is saved, saves over the version read and serves what is saved', async () => {
      const t = await tenant(under);
      expect(await t.read()).toEqual(NONE);

      const saved = await t.save('SO-', 4, '');
      expect(saved.statusCode).toBe(200);
      const doc = documentSetupDocSchema.parse(saved.json());
      expect(doc.setup).toEqual({ numbering: { prefix: 'SO-', digits: 4 } });
      expect(doc.version).not.toBe('');
      expect(await t.read()).toEqual(doc);
      expect((await partOf(t.client, t.id, part))?.record).toEqual(doc.setup);
      // the other kind's part is not touched, and its page still reads its default
      expect(await partOf(t.client, t.id, other)).toBeUndefined();
      expect((await t.read(otherRoute)).version).toBe('');
    });

    it('refuses the root’s save while the kind’s section is closed, 403, writing nothing, and reads on', async () => {
      const t = await tenant(under);
      await putPart(t.client, t.id, 'settings-shown', {
        ...STARTING_SHOWN,
        [kind]: false,
        [other === 'order-setup' ? 'orders' : 'deliveries']: true,
      });
      const refused = await t.save('SO-', 4, '');
      expect(refused.statusCode).toBe(403);
      expect(await partOf(t.client, t.id, part)).toBeUndefined();
      expect(await t.read()).toEqual(NONE);
      // the other kind's section is open, and its save passes
      expect((await t.save('XX-', 3, '', otherRoute)).statusCode).toBe(200);
      await putPart(t.client, t.id, 'settings-shown', { ...STARTING_SHOWN, [kind]: true });
      expect((await t.save('SO-', 4, '')).statusCode).toBe(200);
    });

    it('keeps the other kind’s save beside it, each at a version of its own', async () => {
      const t = await tenant(under);
      const first = documentSetupDocSchema.parse((await t.save('SO-', 3, '')).json());
      const next = await t.save('XX-', 3, '', otherRoute);
      expect(next.statusCode).toBe(200);
      expect(await t.read()).toEqual(first);
      expect((await t.save('SO-', 5, first.version)).statusCode).toBe(200);
    });

    it('refuses a version that moved, 409 holding the setup now, and stores nothing', async () => {
      const t = await tenant(under);
      const first = documentSetupDocSchema.parse((await t.save('SO-', 3, '')).json());
      expect((await t.save('SO-', 5, first.version)).statusCode).toBe(200);

      const stale = await t.save('SO-', 6, first.version);

      expect(stale.statusCode).toBe(409);
      const now = await t.read();
      expect(stale.json<{ current: unknown }>().current).toEqual(now);
      expect(now.setup.numbering.digits).toBe(5);
      expect((await t.save('SO-', 6, '')).statusCode).toBe(409);
      // a stale save of a part never saved: read as the default, so the version is '' and a moved one is refused
      const unsaved = await tenant(under);
      expect((await unsaved.save('SO-', 6, first.version)).statusCode).toBe(409);
    });

    it('refuses, 400, a prefix that is not capitals, digits and hyphens, a long one, no digits, nine digits and a box of no name', async () => {
      const t = await tenant(under);
      const saved = documentSetupDocSchema.parse((await t.save('SO-', 3, '')).json());
      for (const [prefix, digits] of [
        ['so-', 3],
        ['S O', 3],
        ['ABCDEFGHIJK', 3],
        ['SO-', 0],
        ['SO-', 9],
        ['SO-', 1.5],
      ] as const) {
        const refused = await t.save(prefix, digits, saved.version);
        expect(refused.statusCode, `${prefix} ${digits}`).toBe(400);
      }
      expect(await t.read()).toEqual(saved);
      const extra = await t.rootCall.send('PUT', route, {
        ...numbering('SO-', 3),
        version: saved.version,
        id: 1,
      });
      expect(extra.statusCode).toBe(400);
    });

    it('refuses, 400 at the prefix, the prefix the other kind has, the default one too, and two empty prefixes', async () => {
      const t = await tenant(under);
      const otherDefault = NO_DOCUMENT_SETUPS[kind === 'orders' ? 'deliveries' : 'orders'];
      const same = await t.save(otherDefault.numbering.prefix, 3, '');
      expect(same.statusCode).toBe(400);
      expect(same.json<{ details: string }>().details).toBe('prefix-taken');
      expect(await t.read()).toEqual(NONE);

      await putPart(t.client, t.id, other, { numbering: { prefix: 'SO-', digits: 3 } });
      expect((await t.save('SO-', 3, '')).statusCode).toBe(400);
      expect((await t.save('SO-', 3, '', route)).statusCode).toBe(400);
      expect((await t.save('SP-', 3, '')).statusCode).toBe(200);

      await putPart(t.client, t.id, other, { numbering: { prefix: '', digits: 3 } });
      const now = await t.read();
      expect((await t.save('', 3, now.version)).statusCode).toBe(400);
    });

    it('is the root’s alone: a clerk, though they may do all else, is refused a read and a save, 403', async () => {
      const t = await tenant(under);
      const clerk = await t.staff('CLERK', {
        own: { 'staff.canView': true, 'orders.canView': true, 'orders.canEdit': true },
      });
      expect((await clerk.call.get(route)).statusCode).toBe(403);
      const sent = await clerk.call.send('PUT', route, { ...numbering('SO-', 3), version: '' });
      expect(sent.statusCode).toBe(403);
      expect(await t.read()).toEqual(NONE);
    });

    it('reads a part this version does not fully know, and names a part that does not parse as a fault', async () => {
      const t = await tenant(under);
      const v = await putPart(t.client, t.id, part, {
        numbering: { prefix: 'SO-', digits: 3 },
        later: 1,
      });
      const reply = (await t.rootCall.get(route)).json<{ setup: unknown; version: string }>();
      expect(reply).toEqual({
        setup: { numbering: { prefix: 'SO-', digits: 3 }, later: 1 },
        version: v,
      });
      await putPart(t.client, t.id, part, 'broken');
      expect((await t.rootCall.get(route)).statusCode).toBe(500);
    });

    it('leaves one act in the log with the setup before and after', async () => {
      const log = recordingActivity();
      const t = await staffTenant(cs, { activity: log.client });
      const first = documentSetupDocSchema.parse(
        (await t.rootCall.send('PUT', route, { ...numbering('SO-', 3), version: '' })).json(),
      );
      await t.rootCall.send('PUT', route, { ...numbering('SO-', 5), version: first.version });
      const acts = log.entries.filter((entry) => entry.action === under.act);
      expect(acts).toHaveLength(2);
      expect(acts[1]?.memo).toMatchObject({
        outcome: 'saved',
        before: { numbering: { prefix: 'SO-', digits: 3 } },
        after: { numbering: { prefix: 'SO-', digits: 5 } },
      });
    });
  },
);

/** A company with its root, an operator signed in, and the calls to a kind's setup in the root's place. */
async function operated({ clientRoute }: Under, options: Parameters<typeof staffTenant>[1] = {}) {
  const t = await staffTenant(cs, options);
  const op = await joinedOperator({ ...t, app: t.app.app });
  const call = (
    method: 'GET' | 'PUT',
    payload?: unknown,
    headers: Record<string, string> = withAuth(op.authId),
    code = t.code,
    at = clientRoute,
  ) =>
    t.app.app.inject({
      method,
      url: at(code),
      headers,
      payload: payload as object,
    });
  const read = async (at = clientRoute) =>
    documentSetupDocSchema.parse((await call('GET', undefined, undefined, t.code, at)).json());
  const save = (prefix: string, digits: number, version: string, at = clientRoute) =>
    call('PUT', { ...numbering(prefix, digits), version }, undefined, t.code, at);
  return { ...t, op, call, read, save };
}

describe.each(KINDS)(
  'credo’s operator sets a company’s $kind code format in the root’s place',
  (under) => {
    const { route, part, other, otherRoute, kind, clientAct } = under;
    const otherClientRoute = kind === 'orders' ? clientDeliverySetupRoute : clientOrderSetupRoute;

    it('reads the default before any is saved, saves over the version read into the part the root reads, and the root sees it', async () => {
      const t = await operated(under);
      expect(await t.read()).toEqual({ setup: NO_DOCUMENT_SETUPS[kind], version: '' });

      const saved = await t.save('SO-', 4, '');

      expect(saved.statusCode).toBe(200);
      const doc = documentSetupDocSchema.parse(saved.json());
      expect(doc.setup).toEqual({ numbering: { prefix: 'SO-', digits: 4 } });
      expect(documentSetupDocSchema.parse((await t.rootCall.get(route)).json())).toEqual(doc);
      expect((await partOf(t.client, t.id, part))?.record).toEqual(doc.setup);
      expect(await partOf(t.client, t.id, other)).toBeUndefined();
      // the root saves over the operator's version, and the operator over the root's
      const next = documentSetupDocSchema.parse(
        (
          await t.rootCall.send('PUT', route, { ...numbering('SO-', 5), version: doc.version })
        ).json(),
      );
      expect((await t.save('SO-', 6, next.version)).statusCode).toBe(200);
    });

    it('refuses what the root’s save refuses: a moved version a 409 holding the setup now, the other kind’s prefix and a bad prefix each a 400, storing nothing', async () => {
      const t = await operated(under);
      const first = documentSetupDocSchema.parse((await t.save('SO-', 3, '')).json());

      const stale = await t.save('SO-', 5, '');
      expect(stale.statusCode).toBe(409);
      expect(stale.json<{ current: unknown }>().current).toEqual(first);
      const taken = await t.save(
        NO_DOCUMENT_SETUPS[kind === 'orders' ? 'deliveries' : 'orders'].numbering.prefix,
        3,
        first.version,
      );
      expect(taken.statusCode).toBe(400);
      expect(taken.json<{ details: string }>().details).toBe('prefix-taken');
      expect((await t.save('so-', 3, first.version)).statusCode).toBe(400);
      expect(await t.read()).toEqual(first);
      // the other kind keeps its own version
      expect((await t.save('XX-', 3, '', otherClientRoute)).statusCode).toBe(200);
      expect(await t.read()).toEqual(first);
      expect((await t.read(otherClientRoute)).setup.numbering.prefix).toBe('XX-');
      expect((await t.rootCall.get(otherRoute)).statusCode).toBe(200);
    });

    it('saves while credo shows the company no such section, which the root cannot', async () => {
      const t = await operated(under);
      await putPart(t.client, t.id, 'settings-shown', { ...STARTING_SHOWN, [kind]: false });

      expect(
        (await t.rootCall.send('PUT', route, { ...numbering('SO-', 3), version: '' })).statusCode,
      ).toBe(403);
      expect((await t.save('SO-', 3, '')).statusCode).toBe(200);
    });

    it('is the operator’s alone: a 401 without a session or with a client root’s, a 404 for an unknown client', async () => {
      const t = await operated(under);

      for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
        expect((await t.call('GET', undefined, headers)).statusCode).toBe(401);
        expect(
          (await t.call('PUT', { ...numbering('SO-', 3), version: '' }, headers)).statusCode,
        ).toBe(401);
      }
      expect(
        (await t.call('GET', undefined, withAuth(t.op.authId), 'nobody-here')).statusCode,
      ).toBe(404);
    });

    it('writes one entry a save, as the operator’s act of its own: the setup before and after', async () => {
      const recorded = recordingActivity();
      const t = await operated(under, { activity: recorded.client });
      const start = recorded.entries.length;

      await t.save('SO-', 3, '');

      const saved = recorded.entries.slice(start);
      expect(saved).toHaveLength(1);
      expect(saved[0]?.actorId).toMatch(/^operator\./);
      expect(saved[0]).toMatchObject({
        action: clientAct,
        clientId: t.id,
        memo: { outcome: 'saved' },
      });
      expect(saved[0]?.memo).toHaveProperty('before');
      expect(saved[0]?.memo).toHaveProperty('after');
    });
  },
);
