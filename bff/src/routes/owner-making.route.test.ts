import {
  clientLinkPath,
  createClientReplySchema,
  deliveryRoutes,
  newFiledId,
  idSchema,
  recordKeys,
  signUpRoutes,
  storedClientSchema,
  staffCopySchema,
  newestOf,
  PERSON_KIND,
  NO_SWITCHES,
  STARTING_SHOWN,
  STARTING_SWITCHES,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { z } from 'zod';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { partOf } from '../../tests/settings';
import { bffOn, scoped, signIn, storedPeople, withAuth } from '../../tests/tenant';
import { newId, newVersion } from '../ids';
import { hashPassword } from '../calling/password';
import { createClient } from '../records/clients';
import { tenantStorage } from '../records/records';
import { setRootPassword } from '../records/staff-records';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The shape of a sign-in record in `main`'s release, held as a literal: the release this one may be
 * rolled back to must read the root's record as written here. The person's id alone is not that
 * release's: it read a uuid, so a rollback over the change to ulids empties the store first. */
const mainsSignInShape = z.strictObject({
  passwordHash: z.string().nullable(),
  root: z.boolean(),
  employeeId: idSchema.nullable().default(null),
  passwordAt: z.number().default(0),
  generation: z.string().default(''),
});

const HER = 'Nguyễn Thị Hoa';

async function operatorStack() {
  const t = await bffOn(cs);
  const op = await joinedOperator(t);
  const make = (payload: object) =>
    t.app.inject({
      method: 'POST',
      url: '/api/operator/clients',
      headers: withAuth(op.authId),
      payload,
    });
  const made = async (code = 'hoa-co') => {
    const reply = await make({ code, name: 'Hoa Trading', ownerName: HER });
    expect(reply.statusCode).toBe(201);
    const { password } = createClientReplySchema.parse(reply.json());
    const line = storedClientSchema.parse(
      (await t.client.getRecord(recordKeys.client(code)))?.data,
    );
    return { password, id: line.id, keys: recordKeys.tenant(line.id), code };
  };
  return { ...t, op, make, made };
}

describe('The operator’s create makes her the first person', () => {
  it('writes her person NV-001 with no department, position or right, and the root’s with the link, and no sign-in record of her person: she signs in by the root’s', async () => {
    const t = await operatorStack();
    const c = await t.made();

    const root = mainsSignInShape.parse((await t.client.getRecord(c.keys.user('root')))?.data);
    const people = await storedPeople(t.client, c.id);
    expect(people).toHaveLength(1);
    const [person] = people;
    expect(person).toEqual({
      id: root.employeeId,
      code: 'NV-001',
      name: HER,
      department: null,
      position: null,
      permissions: expect.any(Object) as object,
      archived: false,
      extra: {},
      schemaVersion: newestOf(PERSON_KIND),
    });
    expect(person.permissions).toEqual({});
    expect((await t.client.listRecords(c.keys.userPrefix)).records.map(({ key }) => key)).toEqual([
      c.keys.user('root'),
    ]);
    expect(root.root).toBe(true);
    expect(await t.client.getRecord(c.keys.ownerPhone)).toBeNull();
  });

  it('starts the company with the person’s picture on and the other switches off', async () => {
    const t = await operatorStack();
    const c = await t.made();

    expect((await partOf(t.client, c.id, 'staff-switches'))?.record).toEqual(STARTING_SWITCHES);
    expect(STARTING_SWITCHES).toMatchObject({ avatar: true, address: false });
    expect((await partOf(t.client, c.id, 'settings-shown'))?.record).toEqual(STARTING_SHOWN);
    expect((await partOf(t.client, c.id, 'config'))?.record).toMatchObject({
      stock: false,
      reconcile: false,
    });
  });

  it('starts a company made with the base layer alone with every item off and no first setup asked', async () => {
    const t = await operatorStack();
    const made = await createClient(t.client, {
      code: 'plain-co',
      name: 'Plain',
      madeAt: 1,
      base: true,
    });
    if (made === 'taken') throw new Error('the code was free');

    expect((await partOf(t.client, made.id, 'staff-switches'))?.record).toEqual(NO_SWITCHES);
    expect(await partOf(t.client, made.id, 'staff-setup')).toBeDefined();
    expect(await partOf(t.client, made.id, 'first-setup')).toBeUndefined();
  });

  it('the next person added is NV-002, and the root signs in as her with every right', async () => {
    const t = await operatorStack();
    const c = await t.made();
    const door = scoped(t.app, c.code);
    const { response, body } = await signIn(door, { name: 'root', password: c.password });
    expect(response.json()).toMatchObject({
      user: { name: HER, root: true, person: expect.any(String) as string },
    });

    const added = await door.inject({
      method: 'POST',
      url: '/api/employees',
      headers: withAuth(body.authId),
      payload: { name: 'Bình', extra: {} },
    });

    expect(added.statusCode).toBe(201);
    expect(added.json<{ employee: { employee: { code: string } } }>().employee.employee.code).toBe(
      'NV-002',
    );
    const copy = staffCopySchema.parse(
      (
        await door.inject({
          method: 'GET',
          url: '/api/copies/staff',
          headers: withAuth(body.authId),
        })
      ).json(),
    );
    const people = copy.changed ? copy.data.people : [];
    expect(people.map(({ employee: one }) => [one.code, one.owner])).toEqual([
      ['NV-001', true],
      ['NV-002', undefined],
    ]);
  });

  it('SECURITY: the code ROOT, in any case, is no one’s in a company made with an owner: her own is a number, and an add or a change to it is refused', async () => {
    const t = await operatorStack();
    const c = await t.made();
    const door = scoped(t.app, c.code);
    const { body } = await signIn(door, { name: 'root', password: c.password });
    const send = (method: 'POST' | 'PUT', url: string, payload: object) =>
      door.inject({ method, url, headers: withAuth(body.authId), payload });
    const [owner] = await storedPeople(t.client, c.id);
    expect(owner.code).toBe('NV-001');

    for (const code of ['ROOT', 'root']) {
      const add = await send('POST', '/api/employees', { name: 'Bình', code, extra: {} });
      expect([code, add.statusCode]).toEqual([code, 409]);
    }
    const added = await send('POST', '/api/employees', { name: 'Bình', extra: {} });
    const { employee } = added.json<{ employee: { employee: { id: string }; version: string } }>();
    const change = await send('PUT', `/api/employees/${employee.employee.id}`, {
      version: employee.version,
      name: 'Bình',
      extra: {},
      code: 'Root',
    });
    expect(change.statusCode).toBe(409);
    expect((await storedPeople(t.client, c.id)).map((one) => one.code).sort()).toEqual([
      'NV-001',
      'NV-002',
    ]);
  });

  it('SECURITY-ish: a request with no ownerName, or an empty one, is a 400 and writes no company', async () => {
    const t = await operatorStack();

    for (const payload of [
      { code: 'no-name', name: 'X' },
      { code: 'no-name', name: 'X', ownerName: '   ' },
    ]) {
      expect((await t.make(payload)).statusCode).toBe(400);
    }
    expect(await t.client.getRecord(recordKeys.client('no-name'))).toBeNull();
  });

  it('credo’s reset of the root’s password keeps the link', async () => {
    const t = await operatorStack();
    const c = await t.made();
    const before = mainsSignInShape.parse((await t.client.getRecord(c.keys.user('root')))?.data);

    const set = await setRootPassword(
      tenantStorage(t.client, c.id),
      await hashPassword('A-new-secret-9!'),
      () => 5,
    );

    expect(set).toBe('set');
    const after = mainsSignInShape.parse((await t.client.getRecord(c.keys.user('root')))?.data);
    expect(after.employeeId).toBe(before.employeeId);
    expect(after.employeeId).not.toBeNull();
  });

  it('she is a driver whatever the layers say, and delivers', async () => {
    const t = await operatorStack();
    const c = await t.made();
    const door = scoped(t.app, c.code);
    const her = (await signIn(door, { name: 'root', password: c.password })).body.authId;
    // a driver is told there is no such request; anyone else is refused before it is looked for
    const none = await door.inject({
      method: 'POST',
      url: deliveryRoutes.deliver(newFiledId('deliveries', '2026-12-01', newId())),
      headers: withAuth(her),
      payload: { version: newVersion() },
    });
    expect(none.statusCode).toBe(404);
  });
});

describe('A sign-up’s approval makes her the first person, with her phone', () => {
  it('writes her person with her name and the number she signed up with', async () => {
    const t = await operatorStack();
    const asked = await t.app.inject({
      method: 'POST',
      url: signUpRoutes.send,
      payload: {
        name: 'Phú Quý',
        contactName: HER,
        contactPhone: '0901 234 567',
      },
    });
    expect(asked.statusCode).toBe(201);

    const approved = await t.app.inject({
      method: 'POST',
      url: signUpRoutes.approve('phu-quy'),
      headers: withAuth(t.op.authId),
    });

    expect(approved.statusCode).toBe(200);
    const answer = approved.json<{ link: string; password: string }>();
    expect(answer.link).toBe(clientLinkPath('phu-quy'));
    const line = storedClientSchema.parse(
      (await t.client.getRecord(recordKeys.client('phu-quy')))?.data,
    );
    const config = (await partOf(t.client, line.id, 'config'))?.record;
    expect(config).toMatchObject({ languages: ['vi'], defaultLanguage: 'vi' });
    expect((await storedPeople(t.client, line.id))[0]).toMatchObject({
      code: 'NV-001',
      name: HER,
      extra: { phone: '0901234567' },
    });
    const door = scoped(t.app, 'phu-quy');
    const entered = await signIn(door, { name: '0901 234 567', password: answer.password });
    expect(entered.response.json()).toMatchObject({
      user: { name: HER, person: expect.any(String) as string },
    });
  });
});
