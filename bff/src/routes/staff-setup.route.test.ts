import {
  assignColourSlot,
  colourSlotOfName,
  settingsShownSchema,
  staffSetupDocSchema,
  withColourSlots,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const unit = (name: string, extra: object = {}) => ({ name, permissions: {}, extra });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('The root keeps the company’s departments and positions, adding, renaming and removing them; a person names theirs by its id, so a rename follows them, and a removed one shows on them as it was saved', () => {
  it('reads an empty setup before any is saved, and mints an id for each unit sent without one', async () => {
    const t = await staffTenant(cs);
    const empty = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect(empty).toEqual({ setup: { departments: [], positions: [], extra: {} }, version: '' });

    const saved = await t.setup({ departments: [unit('Sales')], positions: [unit('Clerk')] });
    expect(saved.setup.departments[0]?.id).toMatch(UUID);
    expect(saved.setup.positions[0]?.id).toMatch(UUID);
    expect(saved.version).toMatch(/^[0-9a-f]{64}$/);
    const read = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect(read).toEqual(saved);
  });

  it('follows a rename by the id and keeps a removed unit’s name on the person as it was saved', async () => {
    const t = await staffTenant(cs);
    const first = await t.setup({ departments: [unit('Sales')] });
    const sales = first.setup.departments[0];
    const added = await t.rootCall.send('POST', '/api/employees', {
      name: 'Mai Linh',
      code: 'EMP-1',
      extra: {},
      departmentId: sales.id,
    });
    expect(added.statusCode).toBe(201);
    const personId = added.json<{ employee: { employee: { id: string } } }>().employee.employee.id;

    const renamed = await t.setup({ departments: [{ ...sales, name: 'Sales and shops' }] });
    expect(renamed.setup.departments[0]).toEqual({ ...sales, name: 'Sales and shops' });
    const kept = (await t.rootCall.get(`/api/employees/${personId}`)).json<{
      employee: { department: unknown };
    }>();
    expect(kept.employee.department).toEqual({ id: sales.id, name: 'Sales' });

    await t.setup({ departments: [] });
    const removed = (await t.rootCall.get(`/api/employees/${personId}`)).json<{
      employee: { department: unknown };
    }>();
    expect(removed.employee.department).toEqual({ id: sales.id, name: 'Sales' });
  });
});

describe('A department keeps its colour: the server gives it at the save, a rename keeps it, a slot sent is ignored, a position holds none, and a setup stored with none is served with them, in the list’s order', () => {
  it('gives a new department a free slot, keeps it through a rename, ignores a slot sent and drops a position’s', async () => {
    const t = await staffTenant(cs);
    const first = await t.setup({
      departments: [unit('Kho'), unit('Văn phòng'), { ...unit('Giao hàng'), colourSlot: 2 }],
      positions: [{ ...unit('Clerk'), colourSlot: 4 }],
    });
    expect(first.setup.departments.map((d) => d.colourSlot)).toEqual([1, 7, 5]);
    expect(first.setup.positions[0]).not.toHaveProperty('colourSlot');
    const [kho, office, delivery] = first.setup.departments;
    const second = await t.setup({
      departments: [{ ...kho, name: 'Kho lớn', colourSlot: 9 }, office, delivery, unit('Bán hàng')],
    });
    expect(second.setup.departments.map((d) => d.colourSlot)).toEqual([
      1,
      7,
      5,
      assignColourSlot('Bán hàng', [1, 7, 5]),
    ]);
    const freed = await t.setup({ departments: [office, unit('Kho')] });
    expect(freed.setup.departments.map((d) => d.colourSlot)).toEqual([7, colourSlotOfName('Kho')]);
  });

  it('serves a stored setup with no slots with them, in the list’s order, and keeps them at the next save', async () => {
    const t = await staffTenant(cs);
    const ids = ['3f4f8f39-7b8e-4f7e-9d0d-0e6f1f2f3a21', '3f4f8f39-7b8e-4f7e-9d0d-0e6f1f2f3a22'];
    const departments = ['Văn phòng', 'Kho'].map((name, i) => ({
      id: ids[i],
      name,
      permissions: {},
      extra: {},
    }));
    await t.client.putRecord(t.keys.staffSetup, {
      departments,
      positions: [],
      extra: {},
      catalogue: 2,
    });
    const read = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    const inOrder = withColourSlots(departments).map((d) => d.colourSlot);
    expect(read.setup.departments.map((d) => d.colourSlot)).toEqual(inOrder);
    const saved = await t.setup({ departments: [...read.setup.departments, unit('Giao hàng')] });
    expect(saved.setup.departments.map((d) => d.colourSlot)).toEqual(
      withColourSlots([...departments, { name: 'Giao hàng' }]).map((d) => d.colourSlot),
    );
    expect(saved.setup.departments.slice(0, 2).map((d) => d.colourSlot)).toEqual(inOrder);
  });
});

describe('The setup is stored with the mark of the catalogue: one stored without it is read upgraded, one saved after carries it and is not upgraded twice', () => {
  it('reads a setup stored before the split with each unit upgraded, and after a save reads it as saved, the mark on the stored record alone', async () => {
    const t = await staffTenant(cs);
    const id = '3f4f8f39-7b8e-4f7e-9d0d-0e6f1f2f3a02';
    await t.client.putRecord(t.keys.staffSetup, {
      departments: [{ id, name: 'Kho', permissions: { 'orders.canView': true }, extra: {} }],
      positions: [],
      extra: {},
    });

    const read = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect(read.setup.departments[0]?.permissions).toMatchObject({
      'orders.canView': true,
      'customers.canView': true,
      'products.canView': true,
      'deliveries.canView': true,
    });
    expect(read.setup).not.toHaveProperty('catalogue');

    const narrowed = { ...read.setup.departments[0], permissions: { 'orders.canView': true } };
    const saved = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: { ...read.setup, departments: [narrowed] },
      version: read.version,
    });
    expect(saved.statusCode).toBe(200);
    expect((await t.client.getRecord(t.keys.staffSetup))?.data).toMatchObject({ catalogue: 2 });
    const after = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect(after.setup.departments[0]?.permissions).toEqual({ 'orders.canView': true });
    expect(after.setup).not.toHaveProperty('catalogue');
  });
});

describe('A setup stored without the mark is written back upgraded at its first read, so a save from a view read before is a conflict', () => {
  const dept = '3f4f8f39-7b8e-4f7e-9d0d-0e6f1f2f3a11';
  const pos = '3f4f8f39-7b8e-4f7e-9d0d-0e6f1f2f3a12';
  /** A setup as stored before the split: a department with the old two rights, a position refusing the old edit. */
  const old = {
    departments: [
      {
        id: dept,
        name: 'Kho',
        permissions: { 'orders.canView': true, 'orders.canEdit': true },
        extra: {},
      },
    ],
    positions: [{ id: pos, name: 'Clerk', permissions: { 'orders.canEdit': false }, extra: {} }],
    extra: {},
  };

  it('answers the upgraded layers at a new version, stores them with the mark, refuses a save over the old tag with the setup as it is, 409, and saves one over the version served', async () => {
    const t = await staffTenant(cs);
    await t.client.putRecord(t.keys.staffSetup, old);
    const oldTag = (await t.client.getRecord(t.keys.staffSetup))!.tag;

    const read = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect(read.version).not.toBe(oldTag);
    expect(read.setup.departments[0]?.permissions).toMatchObject({
      'customers.canEdit': true,
      'deliveries.canDelete': true,
    });
    expect(read.setup.positions[0]?.permissions).toMatchObject({
      'orders.canEdit': false,
      'customers.canEdit': false,
    });
    const stored = await t.client.getRecord(t.keys.staffSetup);
    expect(stored?.tag).toBe(read.version);
    expect(stored?.data).toMatchObject({
      catalogue: 2,
      departments: [{ permissions: read.setup.departments[0]?.permissions }],
    });

    const stale = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: old,
      version: oldTag,
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: unknown }>().current).toEqual(read);
    expect(await t.client.getRecord(t.keys.staffSetup)).toEqual(stored);

    const fresh = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: read.setup,
      version: read.version,
    });
    expect(fresh.statusCode).toBe(200);
  });

  it('writes nothing for a company that never saved a setup, nor for a read of a marked one', async () => {
    const t = await staffTenant(cs);
    expect((await t.rootCall.get('/api/staff-setup')).json()).toMatchObject({ version: '' });
    expect(await t.client.getRecord(t.keys.staffSetup)).toBeNull();

    const saved = await t.setup({ departments: [unit('Sales')] });
    await t.rootCall.get('/api/staff-setup');
    expect((await t.client.getRecord(t.keys.staffSetup))?.tag).toBe(saved.version);
  });
});

describe('A department or position with people working in it is not removed; one held only by a person who left is', () => {
  it('refuses a save that removes a unit a working person holds, 400, and stores nothing; a unit nobody holds goes', async () => {
    const t = await staffTenant(cs);
    const first = await t.setup({
      departments: [unit('Sales'), unit('Shops')],
      positions: [unit('Clerk'), unit('Lead')],
    });
    const [sales, shops] = first.setup.departments;
    const [clerk, lead] = first.setup.positions;
    await personCalls.added(t.rootCall, {
      code: 'EMP-1',
      departmentId: sales.id,
      positionId: clerk.id,
    });
    await personCalls.added(t.rootCall, { code: 'EMP-2' });
    const sendWith = (departments: object[], positions: object[]) =>
      t.rootCall.send('PUT', '/api/staff-setup', {
        setup: { ...first.setup, departments, positions },
        version: first.version,
      });

    for (const [departments, positions] of [
      [[shops], [clerk, lead]],
      [[sales, shops], [lead]],
    ]) {
      const refused = await sendWith(departments, positions);
      expect(refused.statusCode).toBe(400);
      expect(refused.json<{ details: string }>().details).toBe('setup: a unit still has people');
    }
    expect((await t.rootCall.get('/api/staff-setup')).json()).toEqual(first);

    const freed = await sendWith([sales], [clerk]);
    expect(freed.statusCode).toBe(200);
    expect(staffSetupDocSchema.parse(freed.json()).setup.departments).toHaveLength(1);
  });

  it('lets a unit go once the only person holding it has left, and the person keeps its name', async () => {
    const t = await staffTenant(cs);
    const first = await t.setup({ departments: [unit('Sales')], positions: [unit('Clerk')] });
    const [sales] = first.setup.departments;
    const [clerk] = first.setup.positions;
    const added = await personCalls.added(t.rootCall, {
      code: 'EMP-1',
      departmentId: sales.id,
      positionId: clerk.id,
    });
    const left = await t.rootCall.send(
      'POST',
      `/api/employees/${added.employee.employee.id}/archive`,
      {
        version: added.employee.version,
      },
    );
    expect(left.statusCode).toBe(200);

    const gone = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: { ...first.setup, departments: [], positions: [] },
      version: first.version,
    });
    expect(gone.statusCode).toBe(200);
    const person = await personCalls.doc(t.rootCall, added.employee.employee.id);
    expect(person.employee.department).toEqual({ id: sales.id, name: 'Sales' });
  });
});

describe('The staff setup saves with its tag; a department or position sent without an id gets one minted; a permission the catalogue lacks is a 400', () => {
  it('refuses a save over a setup that moved, 409 with the current one, and stores nothing of it', async () => {
    const t = await staffTenant(cs);
    const first = await t.setup({ departments: [unit('Sales')] });
    const second = await t.setup({ departments: [unit('Shops')] });
    const stale = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: { departments: [unit('From the old page')], positions: [], extra: {} },
      version: first.version,
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: unknown }>().current).toEqual(second);
    expect((await t.rootCall.get('/api/staff-setup')).json()).toEqual(second);

    const firstEver = await staffTenant(cs);
    await firstEver.setup({ departments: [unit('Sales')] });
    const again = await firstEver.rootCall.send('PUT', '/api/staff-setup', {
      setup: { departments: [], positions: [], extra: {} },
      version: '',
    });
    expect(again.statusCode).toBe(409);
  });

  it('answers 409 with the current setup, not 400, for a stale save that names a unit since removed', async () => {
    const t = await staffTenant(cs);
    const first = await t.setup({ departments: [unit('Sales'), unit('Shops')] });
    const [sales, shops] = first.setup.departments;
    // Save 1 removes Shops; save 2, made over the old version, still names it.
    const second = await t.setup({ departments: [sales] });
    const stale = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: { departments: [sales, shops], positions: [], extra: {} },
      version: first.version,
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json<{ current: unknown }>().current).toEqual(second);
  });

  it('refuses a unit or a setup that leaves out its permissions or `extra`, 400, and stores nothing', async () => {
    const t = await staffTenant(cs);
    const saved = await t.setup({
      departments: [unit('Sales', { colour: 'red' })],
      extra: { note: 'kept' },
    });
    const sales = saved.setup.departments[0];
    const { permissions: _p, ...noPermissions } = sales;
    const { extra: _e, ...noExtra } = sales;
    const { extra: _s, ...setupNoExtra } = saved.setup;
    for (const setup of [
      { ...saved.setup, departments: [noPermissions] },
      { ...saved.setup, departments: [noExtra] },
      { ...saved.setup, positions: [{ name: 'New', extra: {} }] },
      setupNoExtra,
    ]) {
      const refused = await t.rootCall.send('PUT', '/api/staff-setup', {
        setup,
        version: saved.version,
      });
      expect(refused.statusCode, JSON.stringify(setup)).toBe(400);
    }
    expect((await t.rootCall.get('/api/staff-setup')).json()).toEqual(saved);
  });

  it('refuses a department name or a position name held twice, 400 naming the part and the name, and stores nothing; a department and a position may share one', async () => {
    const t = await staffTenant(cs);
    const saved = await t.setup({ departments: [unit('Sales')] });
    for (const [part, body] of [
      ['departments', { departments: [unit('Sales'), unit(' Sales ')], positions: [] }],
      ['positions', { departments: [], positions: [unit('Clerk'), unit('Clerk')] }],
    ] as const) {
      const refused = await t.rootCall.send('PUT', '/api/staff-setup', {
        setup: { ...body, extra: {} },
        version: saved.version,
      });
      expect(refused.statusCode).toBe(400);
      expect(refused.body).toContain(part);
      expect(refused.body).toContain(part === 'departments' ? 'Sales' : 'Clerk');
    }
    expect((await t.rootCall.get('/api/staff-setup')).json()).toEqual(saved);
    const shared = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: { departments: [unit('Sales')], positions: [unit('Sales')], extra: {} },
      version: saved.version,
    });
    expect(shared.statusCode).toBe(200);
  });

  it('refuses a permission the catalogue lacks, a version that is no tag, and an id repeated or never saved, 400, and stores nothing', async () => {
    const t = await staffTenant(cs);
    const saved = await t.setup({ departments: [unit('Sales')] });
    const sales = saved.setup.departments[0];
    const bodies = [
      {
        ...saved,
        setup: {
          ...saved.setup,
          departments: [{ ...sales, permissions: { 'staff.canFly': true } }],
        },
      },
      { ...saved, version: 'v1' },
      { ...saved, setup: { ...saved.setup, departments: [sales, sales] } },
      {
        ...saved,
        setup: {
          ...saved.setup,
          departments: [{ ...sales, id: '3f2a91bc-0000-4000-8000-000000000001' }],
        },
      },
      { ...saved, setup: { ...saved.setup, positions: [{ ...sales, id: sales.id }] } },
    ];
    for (const body of bodies) {
      const refused = await t.rootCall.send('PUT', '/api/staff-setup', body);
      expect(refused.statusCode, JSON.stringify(body)).toBe(400);
    }
    expect((await t.rootCall.get('/api/staff-setup')).json()).toEqual(saved);
  });

  it('stores a unit’s extra as it was sent and returns it untouched', async () => {
    const t = await staffTenant(cs);
    const extra = { colour: '#fa0', nested: { a: [1, 'two', null, true] } };
    const saved = await t.setup({ departments: [unit('Sales', extra)], extra: { note: 'kept' } });
    expect(saved.setup.departments[0]?.extra).toEqual(extra);
    expect(saved.setup.extra).toEqual({ note: 'kept' });
  });
});

describe('The root chooses which optional fields the company keeps on a person, a second phone, a photo, off until turned on, and an email, on until turned off; a field turned off is hidden everywhere, and what was stored in it stays', () => {
  const licence = {
    key: 'licence',
    label: { vi: 'Bằng lái', en: 'Licence' },
    kind: 'choice',
    options: [{ value: 'b2', label: { vi: 'B2', en: 'B2' } }],
    inList: true,
  };

  it('stores the person’s fields, the company’s own fields and the numbering, and returns them as saved', async () => {
    const t = await staffTenant(cs);
    const sent = {
      fields: { personalPhone: false, avatar: false },
      customFields: [licence],
      numbering: { prefix: 'NV', digits: 3 },
    };

    const saved = await t.setup(sent);

    expect(saved.setup).toMatchObject(sent);
    const read = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect(read).toEqual(saved);
  });

  it('keeps what a save leaves out, so a caller that predates a part erases nothing, and replaces what it sends', async () => {
    const t = await staffTenant(cs);
    const first = await t.setup({
      fields: { personalPhone: false, avatar: false },
      customFields: [licence],
      numbering: { prefix: 'NV', digits: 3 },
    });

    const renamed = await t.setup({ departments: [unit('Sales')] });
    const replaced = await t.setup({
      fields: { personalPhone: false, avatar: false },
      customFields: [],
      numbering: { prefix: 'A', digits: 2 },
    });

    expect(renamed.setup).toMatchObject({
      fields: first.setup.fields,
      customFields: first.setup.customFields,
      numbering: first.setup.numbering,
    });
    expect(replaced.setup).toMatchObject({
      fields: { personalPhone: false, avatar: false },
      customFields: [],
      numbering: { prefix: 'A', digits: 2 },
    });
  });

  it('leaves the stored email, QR and passkey as they were whatever the root sends: the operator decides them', async () => {
    const t = await staffTenant(cs);
    const stored = { personalPhone: false, avatar: false, email: false, qr: true, passkey: false };
    await t.client.putRecord(
      t.keys.staffSetup,
      { departments: [], positions: [], fields: stored, extra: {} },
      null,
    );

    const saved = await t.setup({
      fields: { personalPhone: true, avatar: false, email: true, qr: false, passkey: true },
    });

    expect(saved.setup.fields).toMatchObject({
      personalPhone: false,
      email: false,
      qr: true,
      passkey: false,
    });
    const kept = await t.client.getRecord(t.keys.staffSetup);
    expect(kept?.data).toMatchObject({ fields: { email: false, qr: true, passkey: false } });

    // a setup that never held them is saved without them: an absent one stays absent
    const bare = await staffTenant(cs);
    const sent = await bare.setup({ fields: { personalPhone: true, avatar: false, qr: true } });
    expect(sent.setup.fields).not.toHaveProperty('qr');
    expect(sent.setup.fields).toMatchObject({ personalPhone: false });
  });

  it('leaves a setup that never held them without them, as `staffConfig` reads it', async () => {
    const t = await staffTenant(cs);

    const saved = await t.setup({ departments: [unit('Sales')] });

    expect(saved.setup).not.toHaveProperty('fields');
    expect(saved.setup).not.toHaveProperty('customFields');
    expect(saved.setup).not.toHaveProperty('numbering');
  });

  it('saves again a setup stored with an own field keyed like a personal item, and refuses a new such key, 400, storing nothing', async () => {
    const t = await staffTenant(cs);
    const text = (key: string) => ({ ...licence, key, kind: 'text', options: [] });
    await t.client.putRecord(
      t.keys.staffSetup,
      { departments: [], positions: [], extra: {}, customFields: [text('address')] },
      null,
    );

    const again = await t.setup({ customFields: [text('address'), text('street')] });
    expect(again.setup.customFields?.map((field) => field.key)).toEqual(['address', 'street']);
    expect((await t.rootCall.get('/api/staff-setup')).json()).toEqual(again);

    const refused = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: {
        departments: [],
        positions: [],
        extra: {},
        customFields: [text('address'), text('birthDate')],
      },
      version: again.version,
    });
    expect(refused.statusCode).toBe(400);
    expect((await t.rootCall.get('/api/staff-setup')).json()).toEqual(again);
  });

  it('refuses a field of no known kind, a key a built-in field holds or one used twice, a choice with no options, and a numbering that makes no code, 400, and stores nothing', async () => {
    const t = await staffTenant(cs);
    const saved = await t.setup({ customFields: [licence] });
    const send = (setup: object) =>
      t.rootCall.send('PUT', '/api/staff-setup', {
        setup: { departments: [], positions: [], extra: {}, ...setup },
        version: saved.version,
      });
    const text = (key: string) => ({ ...licence, key, kind: 'text', options: [] });
    const bad = [
      { customFields: [{ ...licence, kind: 'photo' }] },
      { customFields: [text('phone')] },
      { customFields: [text('personalPhone')] },
      { customFields: [text('note')] },
      { customFields: [text('a'), text('a')] },
      { customFields: [text('1a')] },
      { customFields: [{ ...licence, options: [] }] },
      { numbering: { prefix: 'nv', digits: 3 } },
      { numbering: { prefix: '', digits: 1 } },
      { numbering: { prefix: 'NV', digits: 9 } },
      { fields: { fax: true } },
    ];

    for (const setup of bad) {
      const refused = await send(setup);
      expect(refused.statusCode, JSON.stringify(setup)).toBe(400);
    }
    expect((await t.rootCall.get('/api/staff-setup')).json()).toEqual(saved);
  });
});

describe('The staff setup is the Staff group’s: refused while the company is not shown Staff, read as ever', () => {
  it('refuses a save, 403, and stores nothing; the setup is still read; a company shown Staff saves', async () => {
    const t = await staffTenant(cs);
    const first = await t.setup({ departments: [unit('Sales')] });
    await t.client.putRecord(
      t.keys.settingsShown,
      settingsShownSchema.parse({ staff: false }),
      null,
    );

    const refused = await t.rootCall.send('PUT', '/api/staff-setup', {
      setup: { ...first.setup, departments: [] },
      version: first.version,
    });

    expect(refused.statusCode).toBe(403);
    const read = staffSetupDocSchema.parse((await t.rootCall.get('/api/staff-setup')).json());
    expect(read).toEqual(first);

    await t.client.putRecord(
      t.keys.settingsShown,
      settingsShownSchema.parse({ branding: false }),
      (await t.client.getRecord(t.keys.settingsShown))!.tag,
    );
    const saved = await t.setup({ departments: [] });
    expect(saved.setup.departments).toEqual([]);
  });
});
