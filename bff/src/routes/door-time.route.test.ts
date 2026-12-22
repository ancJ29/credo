import { type CStorageClient } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { seedEmployee, signIn } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const PHONE = '0901234567';
const OWNER_CODE = 'EMP-0001';
const OWNER_EMAIL = 'hoa@example.test';
const WRONG = 'Wrong-pass-9!';

/** A company whose root links its owner (her code, her phone number and her email) beside one
 * colleague (a code and an email), its store's reads counted as the door makes them. */
async function door(methods: { code: boolean; email: boolean }) {
  const reads: string[] = [];
  const t = await staffTenant(cs, {
    wrap: (client): CStorageClient => ({
      ...client,
      async getRecord(key) {
        reads.push('get');
        return await client.getRecord(key);
      },
      async tags(names) {
        reads.push('tags');
        return await client.tags(names);
      },
      async listRecords(prefix, ...rest) {
        reads.push('list');
        return await client.listRecords(prefix, ...rest);
      },
    }),
  });
  const { employee } = await seedEmployee(t.client, t.id, {
    code: OWNER_CODE,
    name: 'Hoa',
    password: null,
    extra: { phone: PHONE },
  });
  const held = (await t.client.getRecord(t.keys.user('root')))!;
  await t.client.putRecord(
    t.keys.user('root'),
    { ...(held.data as object), employeeId: employee.id },
    held.tag,
  );
  await t.client.putRecord(t.keys.ownerPhone, { phone: PHONE }, null);
  await t.methods({ qr: true, email: true, code: true });
  const mine = await personCalls.added(t.rootCall, { code: 'EMP-2', name: 'Lan' });
  const sent = (id: string, version: string, to: string) =>
    t.rootCall.send('PUT', `/api/employees/${id}/email`, { version, email: to });
  expect(
    (await sent(mine.employee.employee.id, mine.employee.version, 'lan@example.test')).statusCode,
  ).toBe(200);
  const owner = await personCalls.doc(t.rootCall, employee.id);
  expect((await sent(employee.id, owner.version, OWNER_EMAIL)).statusCode).toBe(200);
  await t.methods(methods);
  /** What one wrong try of `name` reads from the store, and its answer. */
  const tried = async (name: string) => {
    reads.length = 0;
    const { response } = await signIn(t.app, { name, password: WRONG });
    return { name, status: response.statusCode, reads: [...reads] };
  };
  return { tried };
}

/** Each name's reads and answer, after one try that warms what the door holds. */
async function readsOf(methods: { code: boolean; email: boolean }, names: string[]) {
  const t = await door(methods);
  await t.tried('NOBODY-0');
  await t.tried('nobody@example.test');
  const out = [];
  for (const name of names) out.push(await t.tried(name));
  return out;
}

describe('The door reads the same records for every name typed', () => {
  for (const methods of [
    { code: true, email: true },
    { code: false, email: false },
  ]) {
    const set = JSON.stringify(methods);
    it(`${set}: the root, the owner’s code, her phone in two forms, a colleague’s code and an unknown code read alike`, async () => {
      const tries = await readsOf(methods, [
        'root',
        OWNER_CODE,
        PHONE,
        '0901 234 567',
        'EMP-2',
        'NOBODY-9',
      ]);
      for (const one of tries) expect([one.name, one.status]).toEqual([one.name, 401]);
      for (const one of tries) expect([one.name, one.reads]).toEqual([one.name, tries[0].reads]);
    });

    it(`${set}: the owner’s email, a colleague’s email and an unknown one read alike`, async () => {
      const tries = await readsOf(methods, [
        OWNER_EMAIL,
        'lan@example.test',
        'nobody@example.test',
      ]);
      for (const one of tries) expect([one.name, one.status]).toEqual([one.name, 401]);
      for (const one of tries) expect([one.name, one.reads]).toEqual([one.name, tries[0].reads]);
    });
  }
});
