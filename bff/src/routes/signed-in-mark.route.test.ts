import { DEVICE_HEADER, parseQr } from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { personCalls, staffTenant } from '../../tests/staff';
import { DEVICE, seedEmployee, signIn, storedPeople } from '../../tests/tenant';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

const { added } = personCalls;
type Tenant = Awaited<ReturnType<typeof staffTenant>>;

/** The mark a person holds in the stored list, by their code. */
async function markOf(t: Tenant, code: string) {
  const held = (await storedPeople(t.client, t.id)).find((one) => one.code === code);
  expect(held).toBeDefined();
  return held?.signedIn;
}

describe('C: A person made from now on is marked as never signed in until their first sign-in', () => {
  it('C: One add by hand holds signedIn false, and the first password sign-in makes it true, once', async () => {
    const t = await staffTenant(cs);
    const lan = await added(t.rootCall, { code: 'EMP-0004', name: 'Lan' });
    expect(await markOf(t, 'EMP-0004')).toBe(false);

    const first = await signIn(t.app, { name: 'EMP-0004', password: lan.password as string });
    expect(first.response.statusCode).toBe(200);
    expect(await markOf(t, 'EMP-0004')).toBe(true);

    const again = await signIn(t.app, { name: 'EMP-0004', password: lan.password as string });
    expect(again.response.statusCode).toBe(200);
    expect(await markOf(t, 'EMP-0004')).toBe(true);
  });

  it('C: An import holds signedIn false for each row', async () => {
    const t = await staffTenant(cs);
    const reply = await t.rootCall.send('POST', '/api/employees/import', {
      rows: [{ name: 'Mai Linh', extra: {} }],
    });
    expect(reply.statusCode).toBe(200);
    const people = await storedPeople(t.client, t.id);
    expect(people.length).toBeGreaterThan(0);
    expect(people.every((one) => one.signedIn === false)).toBe(true);
  });

  it('C: A QR sign-in makes it true', async () => {
    const t = await staffTenant(cs);
    await t.methods({ qr: true });
    const mai = await added(t.rootCall, { code: 'EMP-0007', name: 'Mai' });
    const id = mai.employee.employee.id;
    const issued = await t.rootCall.send('POST', `/api/employees/${id}/qr`);
    expect(issued.statusCode).toBe(200);
    const secret = parseQr(
      new URL(issued.json<{ link: string }>().link, 'http://x').searchParams.get('qr'),
    )!.secret;

    const opened = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in-qr',
      headers: { [DEVICE_HEADER]: DEVICE },
      payload: { id, secret },
    });

    expect(opened.statusCode).toBe(200);
    expect(await markOf(t, 'EMP-0007')).toBe(true);
  });

  it('C: A person of before holds none and stays without one after a sign-in; the owner never holds one', async () => {
    const t = await staffTenant(cs);
    const old = await seedEmployee(t.client, t.id, { code: 'EMP-0009', name: 'Cu' });
    expect(await markOf(t, 'EMP-0009')).toBeUndefined();

    const reply = await signIn(t.app, { name: 'EMP-0009', password: old.password as string });

    expect(reply.response.statusCode).toBe(200);
    expect(await markOf(t, 'EMP-0009')).toBeUndefined();
    expect((await storedPeople(t.client, t.id)).some((one) => one.signedIn !== undefined)).toBe(
      false,
    );
  });
});
