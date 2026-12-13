import {
  clientLinkPath,
  createClientReplySchema,
  employeeListReplySchema,
  idSchema,
  recordKeys,
  signUpRoutes,
  storedClientSchema,
  storedEmployeeSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { z } from 'zod';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { joinedOperator } from '../../tests/operator';
import { bffOn, scoped, signIn, withAuth } from '../../tests/tenant';
import { hashPassword } from '../calling/password';
import { tenantStorage } from '../records/records';
import { setSignInPassword } from '../records/staff-records';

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
  it('writes her person EMP-0001 with no department, position or right, her code’s record with no password, and the root’s with the link', async () => {
    const t = await operatorStack();
    const c = await t.made();

    const root = mainsSignInShape.parse((await t.client.getRecord(c.keys.user('root')))?.data);
    const people = (await t.client.listRecords(c.keys.employeePrefix)).records;
    expect(people).toHaveLength(1);
    const person = storedEmployeeSchema.parse(people[0].data);
    expect(person).toEqual({
      id: root.employeeId,
      code: 'EMP-0001',
      name: HER,
      department: null,
      position: null,
      permissions: expect.any(Object) as object,
      archived: false,
      extra: {},
    });
    expect(person.permissions).toEqual({});
    const held = mainsSignInShape.parse((await t.client.getRecord(c.keys.user('emp-0001')))?.data);
    expect(held).toEqual({
      passwordHash: null,
      root: false,
      employeeId: person.id,
      passwordAt: 0,
      generation: '',
    });
    expect(root.root).toBe(true);
    expect(await t.client.getRecord(c.keys.ownerPhone)).toBeNull();
  });

  it('the next person added is EMP-0002, and the root signs in as her with every right', async () => {
    const t = await operatorStack();
    const c = await t.made();
    const door = scoped(t.app, c.code);
    const { response, body } = await signIn(door, { name: 'root', password: c.password });
    expect(response.json()).toMatchObject({ user: { name: HER, root: true, person: true } });

    const added = await door.inject({
      method: 'POST',
      url: '/api/employees',
      headers: withAuth(body.authId),
      payload: { name: 'Bình', extra: {} },
    });

    expect(added.statusCode).toBe(201);
    expect(added.json<{ employee: { employee: { code: string } } }>().employee.employee.code).toBe(
      'EMP-0002',
    );
    const list = employeeListReplySchema.parse(
      (
        await door.inject({ method: 'GET', url: '/api/employees', headers: withAuth(body.authId) })
      ).json(),
    );
    expect(list.employees.map((one) => [one.code, one.owner])).toEqual([
      ['EMP-0001', true],
      ['EMP-0002', undefined],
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

    const set = await setSignInPassword(
      tenantStorage(t.client, c.id),
      'root',
      (user) => user.root,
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
    const drivers = await door.inject({
      method: 'GET',
      url: '/api/drivers',
      headers: withAuth(her),
    });
    expect(drivers.json<{ drivers: { code: string; name: string }[] }>().drivers).toEqual([
      { id: expect.any(String) as string, code: 'EMP-0001', name: HER },
    ]);
    const mine = await door.inject({
      method: 'GET',
      url: '/api/my-deliveries?day=2026-12-01',
      headers: withAuth(her),
    });
    expect(mine.statusCode).toBe(200);
  });
});

describe('A sign-up’s approval makes her the first person, with her phone', () => {
  it('writes her person with her name and the number she signed up with', async () => {
    const t = await operatorStack();
    const asked = await t.app.inject({
      method: 'POST',
      url: signUpRoutes.send,
      payload: {
        code: 'phu-quy',
        name: 'Gạch Men Phú Quý',
        contactName: HER,
        contactPhone: '0901 234 567',
        password: 'Correct-horse-9!',
        keyHash: 'cd'.repeat(32),
      },
    });
    expect(asked.statusCode).toBe(201);

    const approved = await t.app.inject({
      method: 'POST',
      url: signUpRoutes.approve('phu-quy'),
      headers: withAuth(t.op.authId),
    });

    expect(approved.statusCode).toBe(200);
    expect(approved.json()).toEqual({ link: clientLinkPath('phu-quy') });
    const line = storedClientSchema.parse(
      (await t.client.getRecord(recordKeys.client('phu-quy')))?.data,
    );
    const keys = recordKeys.tenant(line.id);
    const people = (await t.client.listRecords(keys.employeePrefix)).records;
    expect(storedEmployeeSchema.parse(people[0].data)).toMatchObject({
      code: 'EMP-0001',
      name: HER,
      extra: { phone: '0901234567' },
    });
    const door = scoped(t.app, 'phu-quy');
    const entered = await signIn(door, { name: '0901 234 567', password: 'Correct-horse-9!' });
    expect(entered.response.json()).toMatchObject({ user: { name: HER, person: true } });
  });
});
