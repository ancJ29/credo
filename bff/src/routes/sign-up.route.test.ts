import {
  DEVICE_HEADER,
  type CStorageClient,
  CLIENT_HEADER,
  recordKeys,
  SIGN_UP_WAITING,
  SIGN_UPS_WAITING_MAX,
  signUpReplySchema,
  signUpRoutes,
  storedSignUpSchema,
} from '@credo/shared';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { newId } from '../ids';
import { type RunningCStorage, startCStorage } from '../../tests/c-storage';
import { bffOn, seedTenant } from '../../tests/tenant';
import { createClient } from '../records/clients';

let cs: RunningCStorage;
beforeAll(async () => {
  cs = await startCStorage(inject('cStorageBinary'));
});
afterAll(async () => {
  await cs.stop();
});

/** The address OK's name makes. */
const CODE = 'phu-quy';
const OK = {
  name: 'Phú Quý',
  contactName: 'Nguyễn Văn An',
  contactPhone: '+84 901 234 567',
};
const TYPED = 'Correct-horse-9!';

/** A BFF whose store counts the writes made to it, for the calls that must write nothing. */
async function counted() {
  const puts: string[] = [];
  const t = await bffOn(cs, {
    wrap: (client): CStorageClient => ({
      ...client,
      putRecord: async (key, data, tag) => {
        puts.push(key);
        return await client.putRecord(key, data, tag);
      },
      removeRecord: async (key, tag) => {
        puts.push(`remove ${key}`);
        return await client.removeRecord(key, tag);
      },
    }),
  });
  return { ...t, puts };
}
type T = Awaited<ReturnType<typeof counted>>;

/** The public send: no session and no company header, as anyone's call. */
const signUp = (t: T, payload: unknown = OK) =>
  t.app.inject({ method: 'POST', url: signUpRoutes.send, payload: payload as object });

const waitingRecord = async (t: T, code = CODE) => {
  const found = await t.client.getRecord(recordKeys.signUp(code));
  return found ? storedSignUpSchema.parse(found.data) : null;
};

describe('a sign-up writes one waiting request and nothing of a company', () => {
  it('answers 201 with the address its name makes, and keeps one record: no index line, settings or root', async () => {
    const t = await counted();
    t.time.advance(5);

    const reply = await signUp(t, {
      ...OK,
      name: '  Phú Quý ',
      contactPhone: ' 0901 234 567 ',
    });

    expect(reply.statusCode).toBe(201);
    expect(signUpReplySchema.parse(reply.json())).toEqual({ code: 'phu-quy' });
    expect(t.puts).toEqual([recordKeys.signUp('phu-quy')]);
    expect(await waitingRecord(t)).toMatchObject({
      name: 'Phú Quý',
      contactName: 'Nguyễn Văn An',
      contactPhone: '0901234567',
      sentAt: t.time.now(),
    });
    expect(await t.client.getRecord(recordKeys.client('phu-quy'))).toBeNull();
  });
});

describe('a waiting company’s address answers every company call 404 marked waiting', () => {
  it('marks the 404 of any company call at that address, which signs no one in, and leaves an unknown address unmarked', async () => {
    const t = await counted();
    await signUp(t);
    const at = (code: string) => ({ [CLIENT_HEADER]: code, [DEVICE_HEADER]: 'device-aaaa-0001' });

    const config = await t.app.inject({
      method: 'GET',
      url: '/api/config',
      headers: at('phu-quy'),
    });
    const signedIn = await t.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in',
      headers: at('phu-quy'),
      payload: { name: 'root', password: TYPED },
    });
    const unknown = await t.app.inject({
      method: 'GET',
      url: '/api/config',
      headers: at('nobody'),
    });

    expect([config.statusCode, signedIn.statusCode, unknown.statusCode]).toEqual([404, 404, 404]);
    expect(config.json()).toEqual({ error: 'Unknown client', details: SIGN_UP_WAITING });
    expect(signedIn.json()).toEqual({ error: 'Unknown client', details: SIGN_UP_WAITING });
    expect(unknown.json()).toEqual({ error: 'Unknown client' });
  });
});

describe('an address kept, taken, being deleted or already waiting is passed over, and writes only the one that is free', () => {
  it('moves each to its -2, and the first waiting request stands', async () => {
    const t = await counted();
    await seedTenant(t.client, 'taken-co');
    await t.client.putRecord(
      recordKeys.clientDeletion('going-co'),
      { id: newId(), name: 'Going', by: newId(), startedAt: 1 },
      null,
    );
    expect((await signUp(t)).statusCode).toBe(201);
    const first = await waitingRecord(t);
    t.puts.length = 0;

    const found: Record<string, string> = {};
    for (const [name, at] of [
      ['WWW', 2],
      ['Operator', 3],
      ['App', 7],
      ['Taken Co', 4],
      ['Going Co', 5],
      ['Phú Quý', 6],
    ] as const) {
      const reply = await signUp(t, { ...OK, name, contactName: `Owner ${at}` });
      expect(reply.statusCode, name).toBe(201);
      found[name] = signUpReplySchema.parse(reply.json()).code;
    }

    expect(found).toEqual({
      WWW: 'www-2',
      Operator: 'operator-2',
      App: 'app-2',
      'Taken Co': 'taken-co-2',
      'Going Co': 'going-co-2',
      'Phú Quý': 'phu-quy-2',
    });
    expect(t.puts).toHaveLength(6);
    expect(await waitingRecord(t)).toEqual(first);
    for (const code of ['www', 'operator', 'app', 'taken-co', 'going-co']) {
      expect(await waitingRecord(t, code), code).toBeNull();
    }
  });
});

describe('two sign-ups of one name at once leave two requests', () => {
  it('answers 201 to both, at the proposal and at its -2', async () => {
    const t = await counted();

    const both = await Promise.all([
      signUp(t, { ...OK, contactName: 'First' }),
      signUp(t, { ...OK, contactName: 'Second' }),
    ]);

    expect(both.map((reply) => reply.statusCode)).toEqual([201, 201]);
    const codes = both.map((reply) => signUpReplySchema.parse(reply.json()).code).sort();
    expect(codes).toEqual(['phu-quy', 'phu-quy-2']);
  });
});

describe('a rival that writes the code between the look-up and the write wins it', () => {
  it('moves the loser to the next address, and the rival’s request stands', async () => {
    const rival = {
      name: 'Rival',
      contactName: 'An',
      contactPhone: '1',
      sentAt: 9,
    };
    let rivalled = false;
    const t = await bffOn(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        putRecord: async (key, data, tag) => {
          if (!rivalled && key === recordKeys.signUp(CODE)) {
            rivalled = true;
            await client.putRecord(key, rival, null);
          }
          return await client.putRecord(key, data, tag);
        },
      }),
    });

    const reply = await t.app.inject({ method: 'POST', url: signUpRoutes.send, payload: OK });

    expect([reply.statusCode, reply.json()]).toEqual([201, { code: 'phu-quy-2' }]);
    const kept = await t.client.getRecord(recordKeys.signUp(CODE));
    expect(storedSignUpSchema.parse(kept?.data).name).toBe('Rival');
  });
});

describe('with 20 requests waiting a sign-up is a 503 that writes nothing', () => {
  it('takes the twentieth and refuses the twenty-first, until one is gone', async () => {
    const t = await counted();
    const stored = { name: 'x', contactName: 'y', contactPhone: '0', sentAt: 1 };
    for (let index = 1; index < SIGN_UPS_WAITING_MAX; index += 1) {
      await t.client.putRecord(
        recordKeys.signUp(`co-${String(index).padStart(2, '0')}`),
        stored,
        null,
      );
    }
    expect((await signUp(t)).statusCode).toBe(201);
    t.puts.length = 0;

    const full = await signUp(t, { ...OK, name: 'One More' });

    expect(full.statusCode).toBe(503);
    expect(t.puts).toEqual([]);
    expect(await waitingRecord(t, 'one-more')).toBeNull();
    const first = await t.client.getRecord(recordKeys.signUp('co-01'));
    await t.client.removeRecord(recordKeys.signUp('co-01'), first?.tag ?? '');
    expect((await signUp(t, { ...OK, name: 'One More' })).statusCode).toBe(201);
  });

  it('answers its own address to the twentieth pressed again, before the count is asked', async () => {
    const t = await counted();
    const stored = { name: 'x', contactName: 'y', contactPhone: '0', sentAt: 1 };
    for (let index = 1; index < SIGN_UPS_WAITING_MAX; index += 1) {
      await t.client.putRecord(
        recordKeys.signUp(`co-${String(index).padStart(2, '0')}`),
        stored,
        null,
      );
    }
    expect((await signUp(t)).statusCode).toBe(201);
    t.puts.length = 0;

    const again = await signUp(t);
    const byName = await signUp(t, { ...OK, contactName: 'Another' });

    expect([again.statusCode, again.json()]).toEqual([201, { code: CODE }]);
    expect(byName.statusCode).toBe(503);
    expect(t.puts).toEqual([]);
  });
});

describe('a field past its bound, or one the page no longer sends, is a 400 that writes nothing', () => {
  const bad: [string, object][] = [
    ['an address sent', { code: 'phu-quy' }],
    ['a password sent', { password: TYPED }],
    ['a name of spaces', { name: '   ' }],
    ['a name past 200', { name: 'x'.repeat(201) }],
    ['a name of no Latin letter', { name: '公司 123' }],
    ['no contact name', { contactName: undefined }],
    ['a contact name of spaces', { contactName: '   ' }],
    ['a contact name past 200', { contactName: 'x'.repeat(201) }],
    ['a phone past 20', { contactPhone: '0'.repeat(21) }],
    ['a phone with a letter', { contactPhone: '090a' }],
    ['a phone that is no phone', { contactPhone: '0901' }],
    ['a key hash sent', { keyHash: 'ab'.repeat(32) }],
    ['one field more', { box: 'home' }],
  ];

  it.each(bad)('answers 400 to %s', async (_what, change) => {
    const t = await counted();

    const reply = await signUp(t, { ...OK, ...change });

    expect(reply.statusCode).toBe(400);
    expect(t.puts).toEqual([]);
  });

  it('answers 400 to no body and an array, and 415 to a body that is not JSON', async () => {
    const t = await counted();

    const none = await t.app.inject({ method: 'POST', url: signUpRoutes.send });
    expect(none.statusCode).toBe(400);
    // a body that is no JSON the server reads at all is the server's own 415
    expect((await signUp(t, 'text')).statusCode).toBe(415);
    const array = await t.app.inject({ method: 'POST', url: signUpRoutes.send, payload: [OK] });
    expect(array.statusCode).toBe(400);
    expect(t.puts).toEqual([]);
  });
});

describe('the request keeps no password, and no hash of one', () => {
  it('stores the three boxes and the time alone, and no answer carries a secret', async () => {
    const t = await counted();

    const reply = await signUp(t);
    const found = await t.client.getRecord(recordKeys.signUp('phu-quy'));

    const kept = storedSignUpSchema.parse(found?.data);
    expect(Object.keys(kept).sort()).toEqual(['contactName', 'contactPhone', 'name', 'sentAt']);
    expect(JSON.stringify(found?.data)).not.toContain('scrypt');
    expect(reply.body).not.toContain('scrypt');
  });

  it('reads an old waiting request that holds a passwordHash', async () => {
    const t = await counted();
    const old = {
      name: 'Cũ',
      contactName: 'An',
      contactPhone: '0901234567',
      passwordHash: 'h',
      sentAt: 1,
    };
    await t.client.putRecord(recordKeys.signUp('old-co'), old, null);

    expect(await waitingRecord(t, 'old-co')).toEqual(old);
  });
});

describe('an operator’s own add refuses a code that is waiting', () => {
  it('answers taken and writes nothing of a company, the request standing', async () => {
    const t = await counted();
    await signUp(t);
    const before = await t.client.getRecord(recordKeys.signUp('phu-quy'));

    expect(await createClient(t.client, { code: 'phu-quy', name: 'Other', madeAt: 1 })).toBe(
      'taken',
    );

    expect(await t.client.getRecord(recordKeys.client('phu-quy'))).toBeNull();
    expect(await t.client.getRecord(recordKeys.signUp('phu-quy'))).toEqual(before);
  });
});

describe('the address is made from the name where she chose none', () => {
  const NAMED = {
    name: 'Công ty TNHH Gạch Men Phú Quý',
    contactName: 'Hoa',
    contactPhone: '0901234567',
  };
  const ask = (t: T, n: number, over: object = {}) =>
    signUp(t, {
      ...NAMED,
      contactName: `Hoa ${n}`,
      ...over,
    });

  it('keeps the name’s own address when it is free, with no suffix', async () => {
    const t = await counted();

    const reply = await ask(t, 1);

    expect(reply.statusCode).toBe(201);
    expect(signUpReplySchema.parse(reply.json())).toEqual({ code: 'gach-men-phu-quy' });
    expect(await waitingRecord(t, 'gach-men-phu-quy')).toMatchObject({ name: NAMED.name });
  });

  it('gives the first free of -2 to -9 where the proposal is taken, a company’s, a kept one or waiting, and a ninth is the last', async () => {
    const t = await counted();
    await seedTenant(t.client, 'gach-men-phu-quy');
    await t.client.putRecord(
      recordKeys.clientDeletion('gach-men-phu-quy-2'),
      { id: newId(), name: 'Going', by: newId(), startedAt: 1 },
      null,
    );

    const codes: string[] = [];
    for (let n = 1; n <= 7; n += 1) {
      const reply = await ask(t, n);
      expect(reply.statusCode).toBe(201);
      codes.push(signUpReplySchema.parse(reply.json()).code);
    }

    expect(codes).toEqual([
      'gach-men-phu-quy-3',
      'gach-men-phu-quy-4',
      'gach-men-phu-quy-5',
      'gach-men-phu-quy-6',
      'gach-men-phu-quy-7',
      'gach-men-phu-quy-8',
      'gach-men-phu-quy-9',
    ]);
    expect((await ask(t, 8)).statusCode).toBe(409);
  });

  it('passes over a kept code as it passes over any other', async () => {
    const t = await counted();

    const reply = await ask(t, 1, { name: 'WWW' });

    expect(signUpReplySchema.parse(reply.json())).toEqual({ code: 'www-2' });
  });

  it('shortens the proposal to fit its suffix in 32 characters', async () => {
    const t = await counted();
    const name = 'Vật liệu Hoa Phát Đạt Hưng Thịnh Phú';
    const first = signUpReplySchema.parse((await ask(t, 1, { name })).json()).code;

    const second = signUpReplySchema.parse((await ask(t, 2, { name })).json()).code;

    expect(first).toHaveLength(32);
    expect(second).toHaveLength(32);
    expect(second.endsWith('-2')).toBe(true);
    expect(second).not.toBe(first);
  });

  it('gives two requests that ask at once for one name two addresses', async () => {
    const t = await counted();

    const both = await Promise.all([ask(t, 1), ask(t, 2), ask(t, 3)]);

    expect(both.map((reply) => reply.statusCode)).toEqual([201, 201, 201]);
    const codes = both.map((reply) => signUpReplySchema.parse(reply.json()).code);
    expect(new Set(codes).size).toBe(3);
    for (const code of codes) expect(await waitingRecord(t, code), code).not.toBeNull();
  });

  it('answers the address it already gave, and keeps one record, where the same boxes are pressed twice', async () => {
    const t = await counted();
    const first = await ask(t, 1);
    const written = t.puts.length;

    const again = await ask(t, 1);

    expect(again.statusCode).toBe(201);
    expect(again.json()).toEqual(first.json());
    expect(t.puts).toHaveLength(written);
    // The proposal was free for the first press; the second does not move on to -2.
    expect(await waitingRecord(t, 'gach-men-phu-quy-2')).toBeNull();
  });

  it('is one record where the same boxes are pressed twice at once, also past a taken proposal', async () => {
    const t = await counted();
    await ask(t, 9);

    const both = await Promise.all([ask(t, 1), ask(t, 1)]);

    expect(both.map((reply) => reply.statusCode)).toEqual([201, 201]);
    const codes = both.map((reply) => signUpReplySchema.parse(reply.json()).code);
    expect(codes[0]).toBe(codes[1]);
    expect(codes[0]).toBe('gach-men-phu-quy-2');
    expect(await waitingRecord(t, 'gach-men-phu-quy-3')).toBeNull();
  });

  it('answers the address a rival request of the same boxes took between the first look and the count', async () => {
    let unseen = true;
    const bare = await bffOn(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        getRecord: async (key) => {
          // The first look at the waiting address finds nothing, as when the rival has not yet written.
          if (key === recordKeys.signUp('gach-men-phu-quy-2') && unseen) {
            unseen = false;
            return null;
          }
          return await client.getRecord(key);
        },
      }),
    });
    const t: T = { ...bare, puts: [] };
    await t.client.putRecord(
      recordKeys.signUp('gach-men-phu-quy'),
      { name: 'x', contactName: 'y', contactPhone: '0', sentAt: 1 },
      null,
    );
    await t.client.putRecord(
      recordKeys.signUp('gach-men-phu-quy-2'),
      { name: NAMED.name, contactName: 'Hoa 1', contactPhone: NAMED.contactPhone, sentAt: 1 },
      null,
    );

    const reply = await ask(t, 1);

    expect(signUpReplySchema.parse(reply.json())).toEqual({ code: 'gach-men-phu-quy-2' });
    expect(await waitingRecord(t, 'gach-men-phu-quy-3')).toBeNull();
  });

  it('answers the address a rival took after the held look, where the write itself finds it taken', async () => {
    let unseen = 2;
    const bare = await bffOn(cs, {
      wrap: (client): CStorageClient => ({
        ...client,
        getRecord: async (key) => {
          // The first look and the held look both find nothing, as when the rival writes only after them:
          // the write then answers taken and the look after it finds the very same request.
          if (key === recordKeys.signUp('gach-men-phu-quy-2') && unseen > 0) {
            unseen -= 1;
            return null;
          }
          return await client.getRecord(key);
        },
      }),
    });
    const t: T = { ...bare, puts: [] };
    await t.client.putRecord(
      recordKeys.signUp('gach-men-phu-quy'),
      { name: 'x', contactName: 'y', contactPhone: '0', sentAt: 1 },
      null,
    );
    await t.client.putRecord(
      recordKeys.signUp('gach-men-phu-quy-2'),
      { name: NAMED.name, contactName: 'Hoa 1', contactPhone: NAMED.contactPhone, sentAt: 1 },
      null,
    );

    const reply = await ask(t, 1);

    expect(signUpReplySchema.parse(reply.json())).toEqual({ code: 'gach-men-phu-quy-2' });
    expect(unseen).toBe(0);
    expect(await waitingRecord(t, 'gach-men-phu-quy-3')).toBeNull();
  });

  it('answers the same request pressed again with its address, and a different key goes to the next', async () => {
    const t = await counted();
    await signUp(t);

    const again = await signUp(t);
    const other = await signUp(t, { ...OK, contactName: 'Another' });

    expect(again.statusCode).toBe(201);
    expect(signUpReplySchema.parse(again.json())).toEqual({ code: CODE });
    expect([other.statusCode, other.json()]).toEqual([201, { code: 'phu-quy-2' }]);
  });

  it('answers a request pressed again with the queue one short of full, as the first press did', async () => {
    const t = await counted();
    await ask(t, 1);
    for (let index = 1; index < SIGN_UPS_WAITING_MAX - 1; index += 1) {
      await t.client.putRecord(
        recordKeys.signUp(`co-${String(index).padStart(2, '0')}`),
        { name: 'x', contactName: 'y', contactPhone: '0', sentAt: 1 },
        null,
      );
    }

    const again = await ask(t, 1);

    expect(again.statusCode).toBe(201);
  });

  it('answers the code alone', async () => {
    const t = await counted();

    const reply = await ask(t, 5);

    expect(reply.json()).toEqual({ code: 'gach-men-phu-quy' });
  });
});
