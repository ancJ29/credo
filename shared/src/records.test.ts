import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { demoId } from './demo';
import { sha256Hex } from './hash';
import {
  CLIENT_CODE_MAX,
  clientCodeSchema,
  deviceIdSchema,
  kindOfKey,
  normaliseClientCode,
  normaliseSignInName,
  PASSKEY_NAME_MAX,
  PHOTO_EXT,
  photoKindSchema,
  photoObjectKey,
  passkeyNameSchema,
  recordKeys,
  storedClientSchema,
  storedAccountSchema,
  storedLinkSchema,
  storedOwnPasskeysSchema,
  storedPasskeySchema,
  storedRosterSchema,
  storedSessionSchema,
  storedUserSchema,
  photoDayOf,
  PHOTO_ENDS,
  PHOTO_KINDS,
} from './records';

describe('the kind of a record', () => {
  it('is the part after the company’s id for a company’s key, and the first part for any other', () => {
    expect(kindOfKey(recordKeys.tenant('t-1').user('nguyen.van'))).toBe('user');
    expect(kindOfKey(recordKeys.tenant('t-1').settings)).toBe('settings');
    expect(kindOfKey(recordKeys.operatorSession('s1'))).toBe('operator');
  });
});

describe('the record keys', () => {
  it('Every tenant key is built from the minted id, and a code reaches its id through one index record', () => {
    const id = demoId(1);
    const tenant = recordKeys.tenant(id);
    expect(tenant.settings).toBe(`tenant.${id}.settings`);
    expect(tenant.user('root')).toBe(`tenant.${id}.user.root`);
    expect(tenant.user('root').startsWith(tenant.userPrefix)).toBe(true);
    expect(tenant.session('device-0001')).toBe(`tenant.${id}.session.device-0001`);
    expect(tenant.employees).toBe(`tenant.${id}.employees.list`);
    expect(tenant.employeePhoto('p1')).toBe(`tenant.${id}.employee-photo.p1`);
    expect(tenant.picture('logo-on-colour')).toBe(`tenant.${id}.picture.logo-on-colour`);
    expect(tenant.seed).toBe(`tenant.${id}.seed`);
    expect(tenant.passkeys('p1')).toBe(`tenant.${id}.passkeys.p1`);
    expect(tenant.passkeys('p1').startsWith(tenant.all)).toBe(true);
    expect(tenant.seed.startsWith(tenant.all)).toBe(true);
    expect(tenant.settings.startsWith(tenant.all)).toBe(true);
    expect(recordKeys.client('acme')).toBe('client.acme');
    expect(recordKeys.clientDeletion('acme')).toBe('client-deletion.acme');
    expect(recordKeys.clientDeletion('acme').startsWith(recordKeys.clientPrefix)).toBe(false);
    const other = recordKeys.tenant(demoId(2));
    expect(other.settings).not.toBe(tenant.settings);
  });

  it('A day’s orders are one record, tenant.<id>.orders.<day>.list, and its requests another, tenant.<id>.deliveries.<day>.list', () => {
    const id = demoId(1);
    const tenant = recordKeys.tenant(id);

    expect(tenant.orders('2026-11-04')).toBe(`tenant.${id}.orders.2026-11-04.list`);
    expect(tenant.deliveries('2026-11-04')).toBe(`tenant.${id}.deliveries.2026-11-04.list`);
    expect(tenant.closedDays('2026-11-04')).toBe(`tenant.${id}.closed-days.2026-11-04.list`);
    expect(tenant.stock).toBe(`tenant.${id}.stock.list`);
    expect(tenant.stockMoves('2026-11-04')).toBe(`tenant.${id}.stock-moves.2026-11-04.list`);
  });

  it('A delivery’s photo is tenant.<id>.delivery-photo.<request id>, a record of its own, under the delivery’s id alone', () => {
    const id = demoId(1);
    const tenant = recordKeys.tenant(id);

    expect(tenant.deliveryPhoto('r1')).toBe(`tenant.${id}.delivery-photo.r1`);
  });

  it('A photo has a record of its own, tenant.<id>.photo.<photo id>', () => {
    const id = demoId(1);

    expect(recordKeys.tenant(id).photo('p1')).toBe(`tenant.${id}.photo.p1`);
    expect(recordKeys.tenant(id).customerLink('c1')).toBe(`tenant.${id}.customer-link.c1`);
  });

  it('C: An email and a QR code each have a record of their own, none of them under the staff list’s prefix', () => {
    const id = demoId(1);
    const tenant = recordKeys.tenant(id);

    expect(tenant.signInEmail('lan@minh-phat.example')).toBe(
      `tenant.${id}.signin-email.lan@minh-phat.example`,
    );
    expect(tenant.signInQr('p1')).toBe(`tenant.${id}.signin-qr.p1`);
    for (const key of [tenant.signInEmail('a@b.example'), tenant.signInQr('p1')]) {
      expect(key.startsWith(`tenant.${id}.user.`)).toBe(false);
    }
  });

  it('C: A sign-in wait’s key ends in the name’s SHA-256, never the name, and starts with its company’s prefix', async () => {
    const id = demoId(1);
    const tenant = recordKeys.tenant(id);
    const hash = await sha256Hex('emp-0001');

    const key = tenant.signInWait(hash);

    expect(key).toBe(`tenant.${id}.signin-wait.${hash}`);
    expect(key.endsWith(hash)).toBe(true);
    expect(key).not.toContain('emp-0001');
    expect(key.startsWith(tenant.all)).toBe(true);
  });

  it('keep the operator’s records apart from every tenant’s', () => {
    expect(recordKeys.operatorRoster).toBe('operator.roster');
    expect(recordKeys.operatorAccount('o1')).toBe('operator.account.o1');
    expect(recordKeys.operatorLink('ab12')).toBe('operator.link.ab12');
    expect(recordKeys.operatorSession('device-0001')).toBe('operator.session.device-0001');
  });
});

describe('a client code', () => {
  it('is 3 to 32 lowercase letters, digits and hyphens, a letter first and a letter or digit last', () => {
    for (const good of ['abc', 'a-1', 'acme-vn', `a${'b'.repeat(30)}c`, 'ab9']) {
      expect(clientCodeSchema.safeParse(good).success, good).toBe(true);
    }
    const bad = ['ab', 'Acme', '1abc', '-abc', 'abc-', 'a_bc', 'a bc', `a${'b'.repeat(31)}c`, ''];
    for (const code of bad) expect(clientCodeSchema.safeParse(code).success, code).toBe(false);
  });

  it('typed or linked in capitals, is lowered and trimmed, and nothing else is changed', () => {
    expect(normaliseClientCode('  ACME-Vn ')).toBe('acme-vn');
    expect(clientCodeSchema.safeParse(normaliseClientCode(' Acme '))).toMatchObject({
      success: true,
    });
  });
});

describe('the index prefix', () => {
  it('Only index records sit under `client.`: no other key the layout builds starts with it', () => {
    const tenant = recordKeys.tenant(demoId(1));
    const others = [
      recordKeys.operatorRoster,
      recordKeys.operatorAccount('o1'),
      recordKeys.operatorLink('ab12'),
      recordKeys.operatorSession('device-0001'),
      tenant.settings,
      tenant.user('root'),
      tenant.session('device-0001'),
      tenant.employees,
    ];
    for (const key of others) expect(key.startsWith('client.'), key).toBe(false);
    expect(recordKeys.client('acme').startsWith(recordKeys.clientPrefix)).toBe(true);
    expect(recordKeys.clientPrefix).toBe('client.');
  });
});

describe('the index and the operator’s account', () => {
  it('An index made before the time was kept reads as none, and one with the time keeps it', () => {
    const id = demoId(1);
    expect(storedClientSchema.parse({ id, name: 'Acme' }).madeAt).toBeUndefined();
    expect(storedClientSchema.parse({ id, name: 'Acme', madeAt: 1_700_000_000_000 }).madeAt).toBe(
      1_700_000_000_000,
    );
    expect(storedClientSchema.safeParse({ id, name: 'Acme', madeAt: 'soon' }).success).toBe(false);
  });

  it('hold an id and a name, and a hash, and nothing more', () => {
    const id = demoId(1);
    expect(storedClientSchema.safeParse({ id, name: 'Acme' }).success).toBe(true);
    expect(storedClientSchema.safeParse({ id: 'acme', name: 'Acme' }).success).toBe(false);
  });

  it('the operator’s roster, account and link hold what the plan’s records say and nothing more', () => {
    const id = demoId(1);
    const line = { id, name: 'boss', state: 'invited', addedBy: null, addedAt: 1, joinedAt: null };
    expect(storedRosterSchema.safeParse({ operators: [line] }).success).toBe(true);
    expect(storedRosterSchema.safeParse({ operators: [{ ...line, state: 'gone' }] }).success).toBe(
      false,
    );
    expect(storedRosterSchema.safeParse({ operators: [{ ...line, level: 2 }] }).success).toBe(
      false,
    );
    const account = { passkeys: [], linkHash: null, generation: 0, spent: [] };
    expect(storedAccountSchema.safeParse(account).success).toBe(true);
    expect(storedAccountSchema.safeParse({ ...account, password: 'x' }).success).toBe(false);
    const link = { operatorId: id, kind: 'join', madeBy: null, endsAt: 5 };
    expect(storedLinkSchema.safeParse(link).success).toBe(true);
    expect(storedLinkSchema.safeParse({ ...link, kind: 'other' }).success).toBe(false);
  });

  it('a session written before the cap was kept reads its issue as 0', () => {
    const old = { secretHash: 'h', user: 'u', expiresAt: 1, device: 'd', generation: '' };
    expect(storedSessionSchema.parse(old).issuedAt).toBe(0);
    expect(storedSessionSchema.parse({ ...old, issuedAt: 9 }).issuedAt).toBe(9);
  });
});

describe('a sign-in record and a session', () => {
  it('A session is refused once its generation differs from the sign-in record’s: a record that predates the generation reads as none, and a session holds one', () => {
    const user = { passwordHash: null, root: false };
    expect(storedUserSchema.parse(user)).toMatchObject({ generation: '', passwordAt: 0 });
    expect(storedUserSchema.parse({ ...user, generation: 'g1' }).generation).toBe('g1');
    const session = { secretHash: 'h', user: 'root', expiresAt: 1, device: 'device-0001' };
    expect(storedSessionSchema.safeParse({ ...session, generation: '' }).success).toBe(true);
    // a session of the old shape, which held a time and no generation, stops resolving
    expect(storedSessionSchema.safeParse({ ...session, passwordAt: 0 }).success).toBe(false);
  });
});

describe('a sign-in name', () => {
  it('is one user whatever its case, spacing or Unicode form', () => {
    expect(normaliseSignInName('  Root ')).toBe('root');
    expect(normaliseSignInName('Đạt'.normalize('NFD'))).toBe(normaliseSignInName('ĐẠT'));
  });
});

describe('a device id', () => {
  it('is 8 to 64 letters, digits, dashes or underscores, never a dot', () => {
    expect(deviceIdSchema.safeParse('3f2a-91bc_ok').success).toBe(true);
    for (const bad of ['short', 'has.a.dot-1234', 'has space 1234', 'x'.repeat(65)]) {
      expect(deviceIdSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('the seed ledger key', () => {
  it('is built by recordKeys and sits outside every prefix the BFF lists', () => {
    const tenant = recordKeys.tenant(demoId(1));
    const listed = [tenant.session(''), tenant.user('')];
    for (const prefix of listed) expect(tenant.seed.startsWith(prefix)).toBe(false);
    expect(tenant.seed).not.toBe(tenant.settings);
  });
});

describe('a stored passkey', () => {
  const passkey = {
    id: 'a',
    publicKey: 'k',
    counter: 0,
    transports: ['internal'],
    addedAt: 1,
    lastUsedAt: null,
  };

  it('names no device beside its name, a person’s or an operator’s', () => {
    const named = { ...passkey, device: 'Windows · Chrome' };
    const account = { linkHash: null, generation: 0, spent: [] };
    for (const [one, kept] of [
      [passkey, true],
      [named, false],
    ] as const) {
      const passkeys = [one];
      expect(storedOwnPasskeysSchema.safeParse({ passkeys, spent: [] }).success).toBe(kept);
      expect(storedAccountSchema.safeParse({ ...account, passkeys }).success).toBe(kept);
    }
  });
});

describe('a passkey’s name', () => {
  const stored = {
    id: 'a',
    publicKey: 'k',
    counter: 0,
    transports: ['internal'],
    addedAt: 1,
    lastUsedAt: null,
  };

  it('is trimmed, in form NFC, 1 to 40 characters', () => {
    expect(PASSKEY_NAME_MAX).toBe(40);
    expect(passkeyNameSchema.parse('  Mac · Chrome ')).toBe('Mac · Chrome');
    expect(passkeyNameSchema.parse('e\u0301')).toBe('\u00e9');
    expect(passkeyNameSchema.safeParse('x'.repeat(40)).success).toBe(true);
    expect(passkeyNameSchema.safeParse('x'.repeat(41)).success).toBe(false);
    expect(passkeyNameSchema.safeParse('   ').success).toBe(false);
    expect(passkeyNameSchema.safeParse('').success).toBe(false);
  });

  it('is kept on a stored key, and a key stored before names reads none', () => {
    const account = (passkeys: unknown[]) =>
      storedAccountSchema.parse({ passkeys, linkHash: null, generation: 0, spent: [] });
    expect(account([stored]).passkeys[0].name).toBeUndefined();
    expect(account([{ ...stored, name: 'Mac · Chrome' }]).passkeys[0].name).toBe('Mac · Chrome');
  });

  it('is kept on a session as the key that signed it in, none for a session stored before', () => {
    const session = { secretHash: 'h', user: 'u', expiresAt: 1, device: 'd', generation: '' };
    expect(storedSessionSchema.parse(session).passkey).toBeUndefined();
    expect(storedSessionSchema.parse({ ...session, passkey: 'a' }).passkey).toBe('a');
  });
});

describe('a rollback to the BFF before names', () => {
  // The record shapes as they were before a passkey's name and a session's passkey: strict, so a
  // key the older code does not know is refused.
  const olderPasskey = z.strictObject({
    id: z.string(),
    publicKey: z.string(),
    counter: z.number(),
    transports: z.array(z.string()),
    addedAt: z.number(),
    lastUsedAt: z.number().nullable(),
  });
  const olderSession = z.strictObject({
    secretHash: z.string(),
    user: z.string(),
    expiresAt: z.number(),
    device: z.string(),
    generation: z.string(),
    issuedAt: z.number().default(0),
  });

  it('reads a key and a session written with no name and no passkey', () => {
    const key = {
      id: 'a',
      publicKey: 'k',
      counter: 0,
      transports: [],
      addedAt: 1,
      lastUsedAt: null,
    };
    const session = { secretHash: 'h', user: 'u', expiresAt: 1, device: 'd', generation: '' };
    expect(olderPasskey.safeParse(storedPasskeySchema.parse(key)).success).toBe(true);
    expect(olderSession.safeParse(storedSessionSchema.parse(session)).success).toBe(true);
    expect(olderPasskey.safeParse({ ...key, name: 'Mine' }).success).toBe(false);
    expect(olderSession.safeParse({ ...session, passkey: 'a' }).success).toBe(false);
  });
});

describe('a photo’s object key', () => {
  const parts = {
    env: 'ridge',
    code: 'an-phat',
    kind: 'delivery',
    day: '2026-12-19',
    id: '01JF3K9V7Q2M8X4N6P0R5T1W3Y',
    type: 'image/jpeg',
  } as const;

  it('is <env>/<tenant-code>/<type-of-photo>/<date>/<photo-name>.<ext>, in ASCII and under 130 bytes', () => {
    const key = photoObjectKey(parts);
    expect(key).toBe('ridge/an-phat/delivery/2026-12-19/01JF3K9V7Q2M8X4N6P0R5T1W3Y.jpg');
    const longest = photoObjectKey({
      ...parts,
      env: 'a'.repeat(31),
      code: 'a'.repeat(CLIENT_CODE_MAX),
    });
    expect(longest.length).toBeLessThan(130);
    expect(longest).toMatch(/^[\x20-\x7e]+$/);
    expect(PHOTO_EXT).toEqual({ 'image/jpeg': 'jpg' });
    expect(photoKindSchema.safeParse('delivery').success).toBe(true);
    expect(photoKindSchema.safeParse('logo').success).toBe(false);
  });

  it('checks each part against its own schema, so nothing a phone sends reaches a key', () => {
    for (const bad of [
      { env: 'Ridge' },
      { env: 'a/b' },
      { env: '' },
      { code: 'An-Phat' },
      { code: '../x' },
      { code: 'a' },
      { kind: 'logo' },
      { kind: 'delivery/..' },
      { day: '2026-02-30' },
      { day: '2026-12-19/x' },
      { id: 'photo-1' },
      { id: '../../secret' },
      { type: 'image/png' },
      { type: 'text/html' },
    ])
      expect(() => photoObjectKey({ ...parts, ...bad } as never), JSON.stringify(bad)).toThrow();
  });

  it('gives back the day of every key it makes, and no day of any other text', () => {
    for (const kind of PHOTO_KINDS) {
      expect(photoDayOf(photoObjectKey({ ...parts, kind }))).toBe(parts.day);
    }
    const made = photoObjectKey(parts);
    for (const other of [
      '',
      'tenant/old.jpg',
      'local/_demo/delivery/door.jpg',
      `x/${made}`,
      `${made}/x`,
      `${made}.jpg`,
      made.replace('.jpg', '.png'),
      made.replace('.jpg', ''),
      made.replace(parts.day, '2026-02-30'),
      made.replace('/delivery/', '/logo/'),
      made.replace(`/${parts.code}/`, '/_demo/'),
      made.replace(`${parts.env}/`, 'A B/'),
      made.replace(parts.id, 'door'),
    ])
      expect(photoDayOf(other), other).toBeNull();
    expect(PHOTO_ENDS).toEqual({ delivery: true, order: true });
  });
});
