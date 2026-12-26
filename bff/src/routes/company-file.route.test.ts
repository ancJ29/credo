import {
  baseSetup,
  EVERY_SIGN_IN_METHOD,
  recordKeys,
  settingsFileOf,
  STARTING_SHOWN,
  STARTING_SIGN_IN_METHODS,
  STARTING_SWITCHES,
  startingConfig,
  storedClientSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { rawSettings } from '../../tests/settings';
import { bffOn, withAuth } from '../../tests/tenant';
import { DEMO_OWN_LINE } from '@credo/shared/demo';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

async function operator() {
  const t = await bffOn(cs);
  const op = await joinedOperator(t);
  const make = async (code: string, file?: string) =>
    await t.app.inject({
      method: 'POST',
      url: '/api/operator/clients',
      headers: withAuth(op.authId),
      payload: { code, name: 'Hoa Sen', ownerName: 'Nguyễn Thị Hoa', ...(file ? { file } : {}) },
    });
  /** The company's settings record, each part's record without its version, and its owner's code. */
  const made = async (code: string) => {
    const line = await t.client.getRecord(recordKeys.client(code));
    const { id } = storedClientSchema.parse(line?.data);
    const parts = Object.fromEntries(
      Object.entries(await rawSettings(t.client, id)).map(([name, { record }]) => [name, record]),
    );
    const people = await t.client.getRecord(recordKeys.tenant(id).employees);
    const [person] = (people?.data as { records: { record: { code: string } }[] }).records;
    return {
      parts,
      owner: person.record.code,
      records: await t.client.listRecords(`tenant.${id}.`),
    };
  };
  return { ...t, make, made };
}

const ORDER_FIELD = {
  key: 'channel',
  label: { vi: 'Kênh', en: 'Channel' },
  kind: 'text' as const,
  options: [],
  inList: false,
  onNote: true as const,
};
const kho = { name: 'Kho', permissions: { 'orders.canEdit': false, 'orders.canView': true } };
const group = settingsFileOf(
  {
    settings: { ...startingConfig('Mẫu'), colour: '#2f7d6d', description: 'mẫu', stock: true },
    shown: { ...STARTING_SHOWN, flow: true },
    signInMethods: EVERY_SIGN_IN_METHOD,
    staffSwitches: { ...STARTING_SWITCHES, idCard: true },
    departments: [kho],
    positions: [{ name: 'Thủ kho', permissions: {} }],
    numbering: { prefix: 'HS', digits: 4 },
    customFields: [],
    customerFields: [],
    productFields: [],
    orderFields: [ORDER_FIELD],
    deliveryFields: [{ ...ORDER_FIELD, key: 'crates', onNote: undefined }],
    line: DEMO_OWN_LINE,
    presses: { 'order/cancelled': ['Kho'] },
  },
  'mau',
);

describe('A company made from a group’s settings file', () => {
  it('starts with the file’s settings, departments, statuses, lists and who presses, under its own name', async () => {
    const t = await operator();

    expect((await t.make('hoa-sen', group)).statusCode).toBe(201);

    const { parts, owner } = await t.made('hoa-sen');
    expect(parts.config).toEqual({
      ...startingConfig('Hoa Sen'),
      colour: '#2f7d6d',
      stock: true,
      reconcile: false,
    });
    expect(parts['settings-shown']).toEqual({ ...STARTING_SHOWN, flow: true });
    expect(parts['signin-methods']).toEqual(EVERY_SIGN_IN_METHOD);
    expect(parts['staff-switches']).toEqual({ ...STARTING_SWITCHES, idCard: true });
    const setup = parts['staff-setup'] as {
      departments: { id: string; name: string; colourSlot: number; permissions: object }[];
      positions: { id: string; name: string }[];
    };
    const [made] = setup.departments;
    expect(setup).toMatchObject({
      departments: [{ name: 'Kho' }],
      positions: [{ name: 'Thủ kho' }],
      numbering: { prefix: 'HS', digits: 4 },
      base: baseSetup().base,
    });
    // over the common layer a department keeps only where it differs
    expect(made.permissions).toMatchObject({ 'orders.canEdit': false });
    expect(made.permissions).not.toHaveProperty('orders.canView');
    expect(made.colourSlot).toBeGreaterThan(0);
    expect(setup.positions[0].id).toBeTruthy();
    expect(owner).toBe('HS0001');
    expect(parts.line).toEqual(DEMO_OWN_LINE);
    expect(parts.presses).toEqual({
      'order/cancelled': { departments: [made.id], people: [], without: [] },
    });
    expect(parts['customer-setup']).toEqual({ customFields: [] });
    expect(parts['product-setup']).toEqual({ customFields: [] });
    expect(parts['order-fields']).toEqual({ customFields: [ORDER_FIELD] });
    expect(parts['delivery-fields']).toMatchObject({ customFields: [{ key: 'crates' }] });
  });

  it('a file of nothing but its head, like no file, leaves a company as one is made today', async () => {
    const t = await operator();

    expect((await t.make('plain')).statusCode).toBe(201);

    const { parts } = await t.made('plain');
    expect(parts).toEqual({
      config: { ...startingConfig('Hoa Sen'), stock: false, reconcile: false },
      'signin-methods': STARTING_SIGN_IN_METHODS,
      'staff-switches': STARTING_SWITCHES,
      'settings-shown': STARTING_SHOWN,
      'staff-setup': baseSetup(),
      'first-setup': { made: { state: 'open' }, quiet: [] },
    });
    // the settings file of a company that set nothing adds no part
    expect((await t.make('bare', settingsFileOf({}, 'mau'))).statusCode).toBe(201);
    expect(Object.keys((await t.made('bare')).parts)).toEqual(Object.keys(parts));
  });

  it('makes nothing for a file refused, whatever the page made of it', async () => {
    const t = await operator();
    const held = async () =>
      (
        await Promise.all(
          [recordKeys.clientPrefix, 'tenant.'].map((prefix) => t.client.listRecords(prefix)),
        )
      ).flatMap(({ records }) => records.map(({ key }) => key));
    const before = await held();

    for (const file of [
      '{',
      settingsFileOf({ presses: { 'order/cancelled': ['Kho'] } }, 'mau'),
      'x'.repeat(256 * 1024 + 1),
    ]) {
      const reply = await t.make('hoa-sen', file);
      expect(reply.statusCode).toBe(400);
      expect(reply.json<{ details: string }>().details).toBe('file');
    }

    expect(await held()).toEqual(before);
  });
});
