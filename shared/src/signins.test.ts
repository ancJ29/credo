import { describe, expect, it } from 'vitest';
import { demoId } from './demo';
import { passkeyItemSchema } from './wire';
import {
  changeOwnPasswordRequestSchema,
  issueQrReplySchema,
  ownPasskeyListReplySchema,
  ownPasswordReplySchema,
  ownPasskeyRemovedReplySchema,
  ownPasskeyAddRequestSchema,
  ownPasskeyOptionsRequestSchema,
  INVITE_DAYS,
  inviteLink,
  parseQr,
  personPasskeysReplySchema,
  qrLink,
  qrSecretSchema,
  signInMethodsReplySchema,
  setEmailRequestSchema,
  signInQrRequestSchema,
  signInRoutes,
  storedSignInEmailSchema,
  storedSignInQrSchema,
  waitAfter,
  waitReplySchema,
  waitShown,
} from './signins';

const ID = demoId(1);
const SECRET = 'q3Zk9d1Xw0pL7mTnB2vC8rYh5sGjA4eF';
const TAG = demoId(99);

describe('the ways to sign in', () => {
  it('C: An email is given or taken back over the version read, and is matched as a sign-in name is', () => {
    expect(setEmailRequestSchema.parse({ version: TAG, email: ' Lan@Minh-Phat.Example ' })).toEqual(
      {
        version: TAG,
        email: 'lan@minh-phat.example',
      },
    );
    expect(setEmailRequestSchema.parse({ version: TAG, email: null }).email).toBeNull();
    for (const bad of ['', 'lan', 'lan@', 'a b@c.example', `${'x'.repeat(200)}@c.example`]) {
      expect(setEmailRequestSchema.safeParse({ version: TAG, email: bad }).success, bad).toBe(
        false,
      );
    }
    expect(setEmailRequestSchema.safeParse({ version: 'x', email: null }).success).toBe(false);
    expect(setEmailRequestSchema.safeParse({ version: TAG }).success).toBe(false);
  });

  it('C: A QR code’s link names the company, the person and a secret, and only such a link is read back', () => {
    const link = qrLink('minh-phat', ID, SECRET);

    expect(link).toBe(`/login?client-code=minh-phat&qr=${ID}.${SECRET}`);
    expect(parseQr(new URL(link, 'https://credo.example').searchParams.get('qr'))).toEqual({
      id: ID,
      secret: SECRET,
    });
    for (const bad of [
      null,
      '',
      ID,
      `${ID}.`,
      `${ID}.short`,
      `not-an-id.${SECRET}`,
      `${ID}.${SECRET}.more`,
      `${ID}.${SECRET}!`,
    ]) {
      expect(parseQr(bad), String(bad)).toBeNull();
    }
    expect(qrSecretSchema.safeParse('x'.repeat(129)).success).toBe(false);
  });

  it('An invitation’s link puts the secret first and the company’s code last, and is read back as a QR code’s is', () => {
    const link = inviteLink('minh-phat', ID, SECRET);

    expect(link).toBe(`/login?invite=${ID}.${SECRET}&client-code=minh-phat`);
    expect(link.endsWith('&client-code=minh-phat')).toBe(true);
    expect(parseQr(new URL(link, 'https://credo.example').searchParams.get('invite'))).toEqual({
      id: ID,
      secret: SECRET,
    });
    expect(INVITE_DAYS).toBe(3);
    expect(signInRoutes.issueInvite(ID)).toBe(`/api/employees/${ID}/invite`);
    const hash = 'a'.repeat(64);
    expect(storedSignInQrSchema.safeParse({ hash, expiresAt: 1, invite: true }).success).toBe(true);
    expect(storedSignInQrSchema.safeParse({ hash, expiresAt: 1 }).success).toBe(true);
    expect(
      storedSignInQrSchema.safeParse({ hash, expiresAt: 1, invite: true, generation: 'g1' })
        .success,
    ).toBe(true);
    expect(storedSignInQrSchema.safeParse({ hash, expiresAt: 1, invite: false }).success).toBe(
      false,
    );
  });

  it('C: A QR code is issued with a link and an end, and a phone opens it with the person and the secret alone', () => {
    expect(issueQrReplySchema.safeParse({ link: '/login', expiresAt: 1 }).success).toBe(true);
    expect(issueQrReplySchema.safeParse({ link: '/login' }).success).toBe(false);
    // the door's read names the four methods and nothing else of the setup; an older BFF's QR alone
    // reads as code, email and passkey on
    expect(signInMethodsReplySchema.parse({ qr: true })).toEqual({
      code: true,
      email: true,
      qr: true,
      passkey: true,
    });
    expect(signInMethodsReplySchema.parse({ qr: false }).qr).toBe(false);
    expect(
      signInMethodsReplySchema.parse({ code: false, email: false, qr: false, passkey: false }),
    ).toEqual({ code: false, email: false, qr: false, passkey: false });
    expect(signInMethodsReplySchema.safeParse({ qr: true, fax: true }).success).toBe(false);
    expect(signInMethodsReplySchema.safeParse({}).success).toBe(false);
    expect(signInQrRequestSchema.safeParse({ id: ID, secret: SECRET }).success).toBe(true);
    expect(signInQrRequestSchema.safeParse({ id: 'x', secret: SECRET }).success).toBe(false);
    expect(signInQrRequestSchema.safeParse({ id: ID, secret: SECRET, extra: 1 }).success).toBe(
      false,
    );
  });

  it('C: An email’s record names the person and when it was claimed, and a QR code’s keeps a hash and an end, never a secret', () => {
    expect(storedSignInEmailSchema.safeParse({ employeeId: ID, at: 5 }).success).toBe(true);
    expect(storedSignInEmailSchema.safeParse({ employeeId: 'x', at: 5 }).success).toBe(false);
    expect(storedSignInEmailSchema.safeParse({ employeeId: ID }).success).toBe(false);
    expect(storedSignInQrSchema.safeParse({ hash: 'a'.repeat(64), expiresAt: 5 }).success).toBe(
      true,
    );
    for (const hash of [SECRET, 'A'.repeat(64), 'a'.repeat(63)]) {
      expect(storedSignInQrSchema.safeParse({ hash, expiresAt: 5 }).success, hash).toBe(false);
    }
    expect(
      storedSignInQrSchema.safeParse({ hash: 'a'.repeat(64), expiresAt: 5, secret: SECRET })
        .success,
    ).toBe(false);
  });

  it('C: One’s own password is changed with the current one given and a new one that follows the rule', () => {
    const ok = { current: 'Old-password-1!', password: 'New-password-2@' };

    expect(changeOwnPasswordRequestSchema.safeParse(ok).success).toBe(true);
    expect(changeOwnPasswordRequestSchema.safeParse({ ...ok, current: '' }).success).toBe(false);
    expect(changeOwnPasswordRequestSchema.safeParse({ ...ok, password: 'weak' }).success).toBe(
      false,
    );
    expect(changeOwnPasswordRequestSchema.safeParse({ password: ok.password }).success).toBe(false);
  });

  it('C: One’s own password is told as whether it is held and since when, and nothing else', () => {
    expect(ownPasswordReplySchema.safeParse({ held: true, setAt: 5 }).success).toBe(true);
    expect(ownPasswordReplySchema.safeParse({ held: false, setAt: null }).success).toBe(true);
    expect(ownPasswordReplySchema.safeParse({ held: true }).success).toBe(false);
    expect(
      ownPasswordReplySchema.safeParse({ held: true, setAt: 5, passwordHash: 'x' }).success,
    ).toBe(false);
  });

  it('C: The routes of these ways sit under the person’s and the sign-in’s', () => {
    expect(signInRoutes.email(ID)).toBe(`/api/employees/${ID}/email`);
    expect(signInRoutes.issueQr(ID)).toBe(`/api/employees/${ID}/qr`);
    expect(signInRoutes.qr).toBe('/api/auth/sign-in-qr');
    expect(signInRoutes.ownQr).toBe('/api/auth/qr');
    expect(signInRoutes.methods).toBe('/api/auth/methods');
    expect(signInRoutes.password).toBe('/api/auth/password');
    expect(signInRoutes.passkeyOptions).toBe('/api/auth/passkey/options');
    expect(signInRoutes.passkeySignIn).toBe('/api/auth/passkey/sign-in');
    expect(signInRoutes.ownPasskeyOptions).toBe('/api/auth/passkey/add-options');
    expect(signInRoutes.ownPasskeyAdd).toBe('/api/auth/passkey/add');
  });

  it('C: The routes of one’s own passkeys and of the root’s sit beside the add', () => {
    expect(signInRoutes.ownPasskeys).toBe('/api/auth/passkeys');
    expect(signInRoutes.ownPasskey('abc')).toBe('/api/auth/passkeys/abc');
    expect(signInRoutes.employeePasskeys(ID)).toBe(`/api/employees/${ID}/passkeys`);
  });

  it('C: A person’s passkey is shown as its id, name, day added, day last used and whether it is the one in use, and nothing of its key', () => {
    const item = { id: 'a', name: 'iPhone · Safari', addedAt: 1, lastUsedAt: null, current: true };
    expect(passkeyItemSchema.parse(item)).toEqual(item);
    expect(passkeyItemSchema.parse({ ...item, name: null }).name).toBeNull();
    expect(passkeyItemSchema.safeParse({ ...item, publicKey: 'k' }).success).toBe(false);
    expect(passkeyItemSchema.safeParse({ id: 'a', addedAt: 1 }).success).toBe(false);
    expect(ownPasskeyListReplySchema.safeParse({ passkeys: [item] }).success).toBe(true);
    expect(ownPasskeyListReplySchema.safeParse({ passkeys: [] }).success).toBe(true);
  });

  it('C: A removal of one’s own answers the passkeys left and the session that replaces the one held', () => {
    const session = {
      authId: 'a',
      expiresAt: 1,
      user: { name: 'x', root: false, permissions: {} },
    };
    const left = [{ id: 'a', name: null, current: false, addedAt: 1, lastUsedAt: null }];
    expect(ownPasskeyRemovedReplySchema.parse({ passkeys: left, session })).toEqual({
      passkeys: left,
      session,
    });
    expect(ownPasskeyRemovedReplySchema.safeParse({ passkeys: left }).success).toBe(false);
    expect(ownPasskeyRemovedReplySchema.safeParse({ session }).success).toBe(false);
  });

  it('C: The root’s count is a whole number, and nothing more', () => {
    expect(personPasskeysReplySchema.parse({ count: 2 })).toEqual({ count: 2 });
    expect(personPasskeysReplySchema.parse({ count: 0 })).toEqual({ count: 0 });
    expect(personPasskeysReplySchema.safeParse({ count: -1 }).success).toBe(false);
    expect(personPasskeysReplySchema.safeParse({ count: 1.5 }).success).toBe(false);
    expect(personPasskeysReplySchema.safeParse({ count: 1, ids: [] }).success).toBe(false);
  });

  it('takes the current password or nothing for a passkey’s options, and no key besides', () => {
    for (const request of [{}, { current: 'Old-password-1!' }]) {
      expect(ownPasskeyOptionsRequestSchema.safeParse(request).success).toBe(true);
    }
    for (const request of [{ current: '' }, { current: 'x'.repeat(1025) }, { password: 'x' }]) {
      expect(ownPasskeyOptionsRequestSchema.safeParse(request).success).toBe(false);
    }
  });

  it('C: A person’s own passkey add is the challenge’s token and the device’s answer, and nothing more', () => {
    const response = {
      id: 'a',
      rawId: 'a',
      type: 'public-key',
      response: {},
      clientExtensionResults: {},
    };
    expect(ownPasskeyAddRequestSchema.safeParse({ token: 't', response }).success).toBe(true);
    expect(ownPasskeyAddRequestSchema.safeParse({ response }).success).toBe(false);
    expect(
      ownPasskeyAddRequestSchema.safeParse({ token: 't', response, confirm: {} }).success,
    ).toBe(false);
  });

  it('C: Five wrong tries wait nothing, the sixth waits 30 seconds, and the wait doubles', () => {
    expect([1, 2, 3, 4, 5].map(waitAfter)).toEqual([0, 0, 0, 0, 0]);
    expect([6, 7, 8, 9, 10].map(waitAfter)).toEqual([30, 60, 120, 240, 480]);
  });

  it('C: No wait passes 15 minutes, from the eleventh wrong try on', () => {
    expect([11, 12, 50, 1000].map(waitAfter)).toEqual([900, 900, 900, 900]);
  });

  it('C: A wait is told in seconds under a minute and whole minutes, rounded up, from one, and the reply has one shape', () => {
    expect(waitShown(30)).toEqual({ unit: 'second', count: 30 });
    expect(waitShown(0.2)).toEqual({ unit: 'second', count: 1 });
    expect(waitShown(60)).toEqual({ unit: 'minute', count: 1 });
    expect(waitShown(61)).toEqual({ unit: 'minute', count: 2 });
    expect(waitReplySchema.safeParse({ error: 'Wait', waitSeconds: 30 }).success).toBe(true);
    expect(waitReplySchema.safeParse({ error: 'Wait', waitSeconds: 0 }).success).toBe(false);
    expect(waitReplySchema.safeParse({ error: 'Wait' }).success).toBe(false);
  });
});
