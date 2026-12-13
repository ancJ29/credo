import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { sha256Hex } from './hash';
import {
  clientCodeSchema,
  deviceIdSchema,
  kindOfKey,
  normaliseClientCode,
  normaliseSignInName,
  PASSKEY_NAME_MAX,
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
} from './records';

describe('the kind of a record', () => {
  it('is the part after the company’s id for a company’s key, and the first part for any other', () => {
    expect(kindOfKey(recordKeys.tenant('t-1').user('nguyen.van'))).toBe('user');
    expect(kindOfKey(recordKeys.tenant('t-1').config)).toBe('config');
    expect(kindOfKey(recordKeys.operatorSession('s1'))).toBe('operator');
  });
});

describe('the record keys', () => {
  it('Every tenant key is built from the minted id, and a code reaches its id through one index record', () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';
    const tenant = recordKeys.tenant(id);
    expect(tenant.config).toBe(`tenant.${id}.config`);
    expect(tenant.user('root')).toBe(`tenant.${id}.user.root`);
    expect(tenant.user('root').startsWith(tenant.userPrefix)).toBe(true);
    expect(tenant.employee('p1').startsWith(tenant.userPrefix)).toBe(false);
    expect(tenant.session('device-0001')).toBe(`tenant.${id}.session.device-0001`);
    expect(tenant.employee('p1')).toBe(`tenant.${id}.employee.p1`);
    expect(tenant.employee('p1').startsWith(tenant.employeePrefix)).toBe(true);
    expect(tenant.staffSetup).toBe(`tenant.${id}.staff-setup`);
    expect(tenant.signInMethods).toBe(`tenant.${id}.signin-methods`);
    expect(tenant.settingsShown).toBe(`tenant.${id}.settings-shown`);
    expect(tenant.employeePhoto('p1')).toBe(`tenant.${id}.employee-photo.p1`);
    expect(tenant.picture('logo-on-colour')).toBe(`tenant.${id}.picture.logo-on-colour`);
    // a photo is never found by the staff list
    expect(tenant.employeePhoto('p1').startsWith(tenant.employeePrefix)).toBe(false);
    expect(tenant.seed).toBe(`tenant.${id}.seed`);
    expect(tenant.passkeys('p1')).toBe(`tenant.${id}.passkeys.p1`);
    expect(tenant.passkeys('p1').startsWith(tenant.all)).toBe(true);
    expect(tenant.passkeys('p1').startsWith(tenant.employeePrefix)).toBe(false);
    expect(tenant.seed.startsWith(tenant.all)).toBe(true);
    expect(tenant.config.startsWith(tenant.all)).toBe(true);
    expect(recordKeys.client('acme')).toBe('client.acme');
    expect(recordKeys.clientDeletion('acme')).toBe('client-deletion.acme');
    expect(recordKeys.clientDeletion('acme').startsWith(recordKeys.clientPrefix)).toBe(false);
    const other = recordKeys.tenant('3f2a91bc-0000-4000-8000-000000000002');
    expect(other.config).not.toBe(tenant.config);
  });

  it('An order is tenant.<id>.order.<day>.<order id>, a request tenant.<id>.delivery.<day>.<request id>, and a day is one prefix', () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';
    const tenant = recordKeys.tenant(id);

    expect(tenant.order('2026-11-04', 'o1')).toBe(`tenant.${id}.order.2026-11-04.o1`);
    expect(tenant.delivery('2026-11-04', 'r1')).toBe(`tenant.${id}.delivery.2026-11-04.r1`);
    expect(tenant.documentNumbering).toBe(`tenant.${id}.document-numbering`);
    expect(tenant.listNumbering).toBe(`tenant.${id}.list-numbering`);
    expect(tenant.listNumbering.startsWith(tenant.customerPrefix)).toBe(false);
    expect(tenant.listNumbering.startsWith(tenant.productPrefix)).toBe(false);
    expect(tenant.order('2026-11-04', 'o1').startsWith(tenant.orderDayPrefix('2026-11-04'))).toBe(
      true,
    );
    expect(tenant.orderDayPrefix('2026-11-04')).toBe(`tenant.${id}.order.2026-11-04.`);
    expect(tenant.deliveryDayPrefix('2026-11-04')).toBe(`tenant.${id}.delivery.2026-11-04.`);
    // one day's prefix finds nothing of another day's, an order's nothing of a request's, and the
    // numbering is in neither
    expect(tenant.order('2026-11-05', 'o1').startsWith(tenant.orderDayPrefix('2026-11-04'))).toBe(
      false,
    );
    expect(
      tenant.delivery('2026-11-04', 'r1').startsWith(tenant.orderDayPrefix('2026-11-04')),
    ).toBe(false);
    for (const prefix of [
      tenant.orderDayPrefix('2026-11-04'),
      tenant.deliveryDayPrefix('2026-11-04'),
    ]) {
      expect(tenant.documentNumbering.startsWith(prefix)).toBe(false);
    }
  });

  it('A delivery’s photo is tenant.<id>.delivery-photo.<day>.<request id>, outside every day’s prefix, so no day’s list reads one', () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';
    const tenant = recordKeys.tenant(id);

    expect(tenant.deliveryPhoto('2026-11-04', 'r1')).toBe(
      `tenant.${id}.delivery-photo.2026-11-04.r1`,
    );
    expect(
      tenant.deliveryPhoto('2026-11-04', 'r1').startsWith(tenant.deliveryDayPrefix('2026-11-04')),
    ).toBe(false);
    expect(
      tenant.deliveryPhoto('2026-11-04', 'r1').startsWith(tenant.orderDayPrefix('2026-11-04')),
    ).toBe(false);
  });

  it('A delivery photo’s object is <tenant id>/<day>/<request id>.jpg, built from the company’s id and the request’s, never from anything the phone sends', () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';

    expect(recordKeys.tenant(id).deliveryPhotoObject('2026-11-04', 'r1')).toBe(
      `${id}/2026-11-04/r1.jpg`,
    );
    expect(recordKeys.tenant('other').deliveryPhotoObject('2026-11-04', 'r1')).not.toBe(
      recordKeys.tenant(id).deliveryPhotoObject('2026-11-04', 'r1'),
    );
  });

  it('C: An email and a QR code each have a record of their own, none of them under the staff list’s prefix', () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';
    const tenant = recordKeys.tenant(id);

    expect(tenant.signInEmail('lan@minh-phat.example')).toBe(
      `tenant.${id}.signin-email.lan@minh-phat.example`,
    );
    expect(tenant.signInQr('p1')).toBe(`tenant.${id}.signin-qr.p1`);
    for (const key of [tenant.signInEmail('a@b.example'), tenant.signInQr('p1')]) {
      expect(key.startsWith(tenant.employeePrefix)).toBe(false);
      expect(key.startsWith(`tenant.${id}.user.`)).toBe(false);
    }
  });

  it('C: A sign-in wait’s key ends in the name’s SHA-256, never the name, and starts with its company’s prefix', async () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';
    const tenant = recordKeys.tenant(id);
    const hash = await sha256Hex('emp-0001');

    const key = tenant.signInWait(hash);

    expect(key).toBe(`tenant.${id}.signin-wait.${hash}`);
    expect(key.endsWith(hash)).toBe(true);
    expect(key).not.toContain('emp-0001');
    expect(key.startsWith(tenant.all)).toBe(true);
    expect(key.startsWith(tenant.employeePrefix)).toBe(false);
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
    const tenant = recordKeys.tenant('3f2a91bc-0000-4000-8000-000000000001');
    const others = [
      recordKeys.operatorRoster,
      recordKeys.operatorAccount('o1'),
      recordKeys.operatorLink('ab12'),
      recordKeys.operatorSession('device-0001'),
      tenant.config,
      tenant.user('root'),
      tenant.session('device-0001'),
      tenant.employee('p1'),
      tenant.employeePrefix,
      tenant.staffSetup,
    ];
    for (const key of others) expect(key.startsWith('client.'), key).toBe(false);
    expect(recordKeys.client('acme').startsWith(recordKeys.clientPrefix)).toBe(true);
    expect(recordKeys.clientPrefix).toBe('client.');
  });
});

describe('the index and the operator’s account', () => {
  it('An index made before the time was kept reads as none, and one with the time keeps it', () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';
    expect(storedClientSchema.parse({ id, name: 'Acme' }).madeAt).toBeUndefined();
    expect(storedClientSchema.parse({ id, name: 'Acme', madeAt: 1_700_000_000_000 }).madeAt).toBe(
      1_700_000_000_000,
    );
    expect(storedClientSchema.safeParse({ id, name: 'Acme', madeAt: 'soon' }).success).toBe(false);
  });

  it('hold an id and a name, and a hash, and nothing more', () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';
    expect(storedClientSchema.safeParse({ id, name: 'Acme' }).success).toBe(true);
    expect(storedClientSchema.safeParse({ id: 'acme', name: 'Acme' }).success).toBe(false);
  });

  it('the operator’s roster, account and link hold what the plan’s records say and nothing more', () => {
    const id = '3f2a91bc-0000-4000-8000-000000000001';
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
  it('row 20: is built by recordKeys and sits outside every prefix the BFF lists', () => {
    const tenant = recordKeys.tenant('3f2a91bc-0000-4000-8000-000000000001');
    const listed = [tenant.employeePrefix, tenant.session(''), tenant.user('')];
    for (const prefix of listed) expect(tenant.seed.startsWith(prefix)).toBe(false);
    expect(tenant.seed).not.toBe(tenant.config);
    expect(tenant.seed).not.toBe(tenant.staffSetup);
  });
});

describe('a company person’s stored passkey', () => {
  const passkey = {
    id: 'a',
    publicKey: 'k',
    counter: 0,
    transports: ['internal'],
    addedAt: 1,
    lastUsedAt: null,
  };

  it('holds the device named at its add, and one stored before reads none', () => {
    const named = storedOwnPasskeysSchema.parse({
      passkeys: [{ ...passkey, device: 'iPhone · Safari' }],
      spent: [],
    });
    expect(named.passkeys[0].device).toBe('iPhone · Safari');
    const before = storedOwnPasskeysSchema.parse({ passkeys: [passkey], spent: [] });
    expect(before.passkeys[0].device ?? null).toBeNull();
    expect(
      storedOwnPasskeysSchema.parse({ passkeys: [{ ...passkey, device: null }], spent: [] })
        .passkeys[0].device,
    ).toBeNull();
  });

  it('the operators’ records do not move: their passkey takes no device', () => {
    const account = {
      passkeys: [{ ...passkey, device: 'Windows · Chrome' }],
      linkHash: null,
      generation: 0,
      spent: [],
    };
    expect(storedAccountSchema.safeParse(account).success).toBe(false);
    expect(storedAccountSchema.safeParse({ ...account, passkeys: [passkey] }).success).toBe(true);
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
