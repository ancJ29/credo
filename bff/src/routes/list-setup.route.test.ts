import {
  clientCustomerSetupRoute,
  clientProductSetupRoute,
  COPIES_ROUTE,
  configDocSchema,
  copiesReplySchema,
  copyRoute,
  listFieldsCopySchema,
  listSetupDocSchema,
} from '@credo/shared';
import { DEMO_OWN_STATUSES } from '@credo/shared/demo';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { recordingActivity } from '../../tests/audit';
import { joinedOperator } from '../../tests/operator';
import { withAuth } from '../../tests/tenant';
import { startingConfig } from '../records/clients';
import { partOf, putPart } from '../../tests/settings';
import { staffTenant } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const GROUP = {
  key: 'group',
  label: { vi: 'Nhóm khách hàng', en: 'Customer group' },
  kind: 'choice',
  options: [
    { value: 'dealer', label: { vi: 'Đại lý', en: 'Dealer' } },
    { value: 'retail', label: { vi: 'Khách lẻ', en: 'Retail' } },
  ],
  inList: true,
};
const TAX = {
  key: 'taxId',
  label: { vi: 'Mã số thuế', en: 'Tax id' },
  kind: 'text',
  options: [],
  inList: false,
};

/** The two lists, each the same: its root's route, the operator's, its part and its act. */
const LISTS = [
  {
    list: 'customers',
    route: '/api/customer-setup',
    clientRoute: clientCustomerSetupRoute,
    part: 'customer-setup',
    other: 'product-setup',
    act: 'client.customerSetup',
  },
  {
    list: 'products',
    route: '/api/product-setup',
    clientRoute: clientProductSetupRoute,
    part: 'product-setup',
    other: 'customer-setup',
    act: 'client.productSetup',
  },
] as const;
type Under = (typeof LISTS)[number];

async function tenant({ route }: Under) {
  const t = await staffTenant(cs);
  const read = async () => listSetupDocSchema.parse((await t.rootCall.get(route)).json());
  const save = (customFields: object[], version: string) =>
    t.rootCall.send('PUT', route, { setup: { customFields }, version });
  return { ...t, read, save };
}

describe.each(LISTS)(
  'The root keeps the $list’ own fields in a part of the settings record of its own',
  (under) => {
    const { route, part, other, list } = under;
    it('reads no field and no version before any is saved, saves them over the version read and serves them as saved', async () => {
      const t = await tenant(under);
      expect(await t.read()).toEqual({ setup: { customFields: [] }, version: '' });

      const saved = await t.save([GROUP, TAX], '');
      expect(saved.statusCode).toBe(200);
      const doc = listSetupDocSchema.parse(saved.json());
      expect(doc.setup.customFields.map((field) => field.key)).toEqual(['group', 'taxId']);
      expect(doc.version).not.toBe('');
      expect(await t.read()).toEqual(doc);
      expect((await partOf(t.client, t.id, part))?.record).toEqual(doc.setup);
      // the other list's part is not touched
      expect(await partOf(t.client, t.id, other)).toBeUndefined();
    });

    it('keeps a colour’s save and a save of the staff setup beside it, and they keep it', async () => {
      const t = await tenant(under);
      const first = listSetupDocSchema.parse((await t.save([TAX], '')).json());

      await putPart(t.client, t.id, 'config', startingConfig('Acme'));
      const config = configDocSchema.parse((await t.rootCall.get('/api/config')).json());
      const colour = await t.rootCall.send('PUT', '/api/config', {
        config: { ...config.config, colour: '#223344' },
        version: config.version,
      });
      expect(colour.statusCode).toBe(200);
      await t.setup({ departments: [{ name: 'Sales', permissions: {}, extra: {} }] });
      expect(await t.read()).toEqual(first);

      const second = await t.save([TAX, GROUP], first.version);
      expect(second.statusCode).toBe(200);
      expect((await partOf(t.client, t.id, 'staff-setup'))?.record).toMatchObject({
        departments: [{ name: 'Sales' }],
      });
      expect((await partOf(t.client, t.id, 'config'))?.record).toMatchObject({ colour: '#223344' });
    });

    it('refuses a version that moved, 409 holding the setup now, and stores nothing', async () => {
      const t = await tenant(under);
      const first = listSetupDocSchema.parse((await t.save([TAX], '')).json());
      expect((await t.save([GROUP], first.version)).statusCode).toBe(200);

      const stale = await t.save([], first.version);

      expect(stale.statusCode).toBe(409);
      const now = await t.read();
      expect(stale.json<{ current: unknown }>().current).toEqual(now);
      expect(now.setup.customFields.map((field) => field.key)).toEqual(['group']);
      expect((await t.save([], '')).statusCode).toBe(409);
    });

    it('refuses, 400, a reserved key, a key twice, a choice with no option, a field of no known kind and thirty-one fields', async () => {
      const t = await tenant(under);
      const saved = listSetupDocSchema.parse((await t.save([TAX], '')).json());
      const text = (key: string) => ({ ...TAX, key });
      const bad = [
        [text('phone')],
        [text('note')],
        [text('birthDate')],
        [text('a'), text('a')],
        [text('1a')],
        [{ ...GROUP, options: [] }],
        [{ ...TAX, kind: 'photo' }],
        Array.from({ length: 31 }, (_, n) => text(`k${n}`)),
      ];
      for (const fields of bad) {
        const refused = await t.save(fields, saved.version);
        expect(refused.statusCode, JSON.stringify(fields).slice(0, 80)).toBe(400);
      }
      expect(await t.read()).toEqual(saved);
      const extra = await t.rootCall.send('PUT', route, {
        setup: { customFields: [], fax: true },
        version: saved.version,
      });
      expect(extra.statusCode).toBe(400);
    });

    it('is the root’s alone: a clerk, though they may do all else, is refused a read and a save, 403', async () => {
      const t = await tenant(under);
      const clerk = await t.staff('CLERK', {
        own: {
          'staff.canView': true,
          'customers.canView': true,
          'customers.canEdit': true,
          'products.canView': true,
          'products.canEdit': true,
        },
      });
      expect((await clerk.call.get(route)).statusCode).toBe(403);
      const sent = await clerk.call.send('PUT', route, {
        setup: { customFields: [TAX] },
        version: '',
      });
      expect(sent.statusCode).toBe(403);
      expect(await t.read()).toEqual({ setup: { customFields: [] }, version: '' });
    });

    it('is refused, 403, while credo does not show the company the group, and read as before; shown again, it saves', async () => {
      const t = await tenant(under);
      const kept = listSetupDocSchema.parse((await t.save([TAX], '')).json());
      const all = { branding: true, languages: true, staff: true, customers: true, products: true };
      await putPart(t.client, t.id, 'settings-shown', { ...all, [list]: false });

      expect((await t.save([GROUP], kept.version)).statusCode).toBe(403);
      expect(await t.read()).toEqual(kept);

      await putPart(t.client, t.id, 'settings-shown', all);
      expect((await t.save([GROUP], kept.version)).statusCode).toBe(200);
    });

    it('is refused only where its own group is hidden: a company with four answers stored (the products’ group not yet answered) reads the products as shown', async () => {
      const t = await tenant(under);
      const four = {
        branding: true,
        languages: true,
        staff: true,
        customers: list !== 'customers',
      };
      await putPart(t.client, t.id, 'settings-shown', four);

      const reply = await t.save([TAX], '');

      expect(reply.statusCode).toBe(list === 'customers' ? 403 : 200);
    });
  },
);

describe('Everybody who signs in gets the definitions as the copy `list-fields`', () => {
  it('serves each list’s fields to a clerk who has no right to see settings; the version moves with a save of either, and the copy is sent again then', async () => {
    const [customers, products] = LISTS;
    const t = await tenant(customers);
    const saveProducts = (customFields: object[], version: string) =>
      t.rootCall.send('PUT', products.route, { setup: { customFields }, version });
    const clerk = await t.staff('CLERK', { own: { 'customers.canView': true } });
    const alone = async () => {
      const reply = await clerk.call.get(copyRoute('list-fields'));
      expect(reply.statusCode).toBe(200);
      const copy = listFieldsCopySchema.parse(reply.json());
      if (!copy.changed) throw new Error('a copy held at no version is sent');
      return copy;
    };
    const before = await alone();
    expect(before.data).toEqual({ customers: [], products: [] });

    const saved = listSetupDocSchema.parse((await t.save([GROUP, TAX], '')).json());
    const after = await alone();
    expect(after.version).not.toBe(before.version);
    expect(after.data.customers.map((field) => field.key)).toEqual(['group', 'taxId']);
    expect(after.data.products).toEqual([]);
    expect(saved.setup.customFields).toHaveLength(2);

    const bothSaved = listSetupDocSchema.parse((await saveProducts([TAX], '')).json());
    const both = await alone();
    expect(both.version).not.toBe(after.version);
    expect(both.data.products.map((field) => field.key)).toEqual(['taxId']);
    expect(both.data.customers.map((field) => field.key)).toEqual(['group', 'taxId']);
    await saveProducts([], bothSaved.version);

    const held = { 'list-fields': (await alone()).version };
    const again = await clerk.call.send('POST', COPIES_ROUTE, { held });
    expect(copiesReplySchema.parse(again.json()).moved).toEqual({});
    await t.save([TAX], saved.version);
    const sent = await clerk.call.send('POST', COPIES_ROUTE, { held });
    expect(Object.keys(copiesReplySchema.parse(sent.json()).moved)).toEqual(['list-fields']);
  });

  it('own-statuses#9: carries the company’s statuses and rules once it has saved some, to a clerk who has no right to see settings; a company that saved none is sent none', async () => {
    const t = await tenant(LISTS[0]);
    const clerk = await t.staff('CLERK', { own: { 'orders.canView': true } });
    const read = async () => {
      const copy = listFieldsCopySchema.parse(
        (await clerk.call.get(copyRoute('list-fields'))).json(),
      );
      if (!copy.changed) throw new Error('a copy held at no version is sent');
      return copy;
    };
    expect((await read()).data).not.toHaveProperty('flow');
    await putPart(t.client, t.id, 'flow', DEMO_OWN_STATUSES);
    const after = await read();
    expect(after.data.flow).toEqual(DEMO_OWN_STATUSES);
  });
});

/** A company with its root, an operator signed in, and the calls to a list's setup in the root's place. */
async function operated({ clientRoute }: Under, options: Parameters<typeof staffTenant>[1] = {}) {
  const t = await staffTenant(cs, options);
  const op = await joinedOperator({ ...t, app: t.app.app });
  const call = (
    method: 'GET' | 'PUT',
    payload?: unknown,
    headers: Record<string, string> = withAuth(op.authId),
    code = t.code,
  ) =>
    t.app.app.inject({
      method,
      url: clientRoute(code),
      headers,
      payload: payload as object,
    });
  const read = async () => listSetupDocSchema.parse((await call('GET')).json());
  const save = (customFields: object[], version: string) =>
    call('PUT', { setup: { customFields }, version });
  return { ...t, op, call, read, save };
}

describe.each(LISTS)(
  'credo’s operator sets a company’s $list’ own fields in the root’s place',
  (under) => {
    const { route, part, list, act } = under;
    it('reads none before any is saved, saves them over the version read into the same part the root reads, and the root sees them', async () => {
      const t = await operated(under);
      expect(await t.read()).toEqual({ setup: { customFields: [] }, version: '' });

      const saved = await t.save([GROUP, TAX], '');

      expect(saved.statusCode).toBe(200);
      const doc = listSetupDocSchema.parse(saved.json());
      expect(doc.version).not.toBe('');
      expect(listSetupDocSchema.parse((await t.rootCall.get(route)).json())).toEqual(doc);
      expect((await partOf(t.client, t.id, part))?.record).toEqual(doc.setup);
      // the root saves over the operator's version, and the operator over the root's
      const next = listSetupDocSchema.parse(
        (
          await t.rootCall.send('PUT', route, {
            setup: { customFields: [TAX] },
            version: doc.version,
          })
        ).json(),
      );
      expect((await t.save([], next.version)).statusCode).toBe(200);
    });

    it('refuses what the root’s save refuses: a version that moved a 409 holding the setup now, a reserved key, a key twice, a choice with no option each a 400, storing nothing', async () => {
      const t = await operated(under);
      const first = listSetupDocSchema.parse((await t.save([TAX], '')).json());
      const text = (key: string) => ({ ...TAX, key });

      const stale = await t.save([GROUP], '');
      expect(stale.statusCode).toBe(409);
      expect(stale.json<{ current: unknown }>().current).toEqual(first);
      for (const fields of [[text('phone')], [text('a'), text('a')], [{ ...GROUP, options: [] }]]) {
        expect((await t.save(fields, first.version)).statusCode).toBe(400);
      }
      expect(await t.read()).toEqual(first);
    });

    it('saves while credo shows the company no group of the list, which the root cannot', async () => {
      const t = await operated(under);
      await putPart(t.client, t.id, 'settings-shown', {
        branding: true,
        languages: true,
        staff: true,
        customers: true,
        products: true,
        [list]: false,
      });

      expect(
        (
          await t.rootCall.send('PUT', route, {
            setup: { customFields: [TAX] },
            version: '',
          })
        ).statusCode,
      ).toBe(403);
      expect((await t.save([TAX], '')).statusCode).toBe(200);
    });

    it('is the operator’s alone: a 401 without a session or with a client root’s, a 404 for an unknown client', async () => {
      const t = await operated(under);

      for (const headers of [{}, withAuth('not-a-handle'), withAuth(t.root)]) {
        expect((await t.call('GET', undefined, headers)).statusCode).toBe(401);
        expect(
          (await t.call('PUT', { setup: { customFields: [] }, version: '' }, headers)).statusCode,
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

      await t.save([TAX], '');

      const saved = recorded.entries.slice(start);
      expect(saved).toHaveLength(1);
      expect(saved[0]?.actorId).toMatch(/^operator\./);
      expect(saved[0]).toMatchObject({
        action: act,
        clientId: t.id,
        memo: { outcome: 'saved' },
      });
      expect(saved[0]?.memo).toHaveProperty('before');
      expect(saved[0]?.memo).toHaveProperty('after');
    });
  },
);
