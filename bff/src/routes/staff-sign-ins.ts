import { randomBytes } from 'node:crypto';
import {
  ATTEMPTS,
  clientCodeSchema,
  CLIENT_HEADER,
  CStorageError,
  DAY_MS,
  normaliseSignInName,
  INVITE_DAYS,
  inviteLink,
  QR_MINUTES,
  qrLink,
  recordKeys,
  setEmailRequestSchema,
  sha256Hex,
  signInRoutes,
  staffConfig,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, exempt, personOf } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { mustNotBeOwner } from '../records/owner';
import { readOwnPasskeys, removeAllOwnPasskeys } from '../records/passkeys';
import { claimEmail } from '../records/sign-ins';
import { changePerson, docOf, mustFindPerson } from '../records/staff-list';
import { readEmailClaim, readQr, readSetup, readSignIn } from '../records/staff-records';
import { type Deps, idOf, paramsOf, type Who } from './request';
import { answered, endSessionsOf, mustClaim, unchanged } from './staff';

/** How a person signs in besides a password: an email, and a QR code. */
export function registerStaffSignIns(app: FastifyInstance, deps: Deps) {
  const { now, forClient, signedIn, mustBeRoot } = deps;

  /** An email given, changed or taken back: the root's alone, and only while the company has the
   * email sign-in on (403 otherwise). The new email is claimed first, the
   * person is written with it over the tag they were read at, and the old record is removed after, so
   * the old email is free again. A version that moved gives the claim back and answers 409 with the
   * person. No mail is sent whatever the answer. */
  app.put(
    signInRoutes.email(':id'),
    { ...forClient, config: { audit: 'employee.email' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustBeRoot(who);
      const id = idOf(request);
      const body = parse(setEmailRequestSchema, request.body);
      const { storage } = request;
      const found = await mustFindPerson(storage, id);
      if (!staffConfig((await readSetup(storage)).setup).fields.email) {
        throw new HttpError(403, 'Forbidden');
      }
      const before = found.record.email ?? null;
      if (body.email === before) return await unchanged(request, entry, id);
      if (body.version !== found.v) throw conflict(await docOf(storage, found));
      const keyOf = recordKeys.tenant(request.tenantId).signInEmail;
      // The old email's record, read before the new one is claimed: it is removed over this tag
      // alone, so a claim of the same email made since (a change back) is never removed.
      const old = before === null ? null : await readEmailClaim(storage, before);
      const claim =
        body.email === null
          ? null
          : mustClaim(await claimEmail(storage, body.email, id, now), 'email');
      const changed = await changePerson(request, id, body.version, ({ email: _was, ...person }) =>
        body.email === null ? person : { ...person, email: body.email },
      ).catch(async (error: unknown) => {
        if (claim && error instanceof HttpError) {
          await storage.removeRecord(keyOf(body.email!), claim.tag);
        }
        throw error;
      });
      const answer = await answered(request, entry, changed);
      if (old?.claim.employeeId === id) await storage.removeRecord(keyOf(before!), old.tag);
      return answer;
    },
  );

  /** A one-time sign-in for one person, the root's alone and only while the company has the QR switch
   * on: 32 random bytes of which only the hash is kept, in the person's one record, replacing the last
   * over the tag it was read at (a QR code and an invitation replace each other: one live secret at
   * most). The secret is in the answer's link and nowhere else: never in the entry, never in an error. */
  async function issueOneTime(request: FastifyRequest, who: Who, invite: boolean) {
    const entry = declare(request, personOf(who), paramsOf(request).id);
    mustBeRoot(who);
    const id = idOf(request);
    await mustNotBeOwner(request.storage, id);
    const { record: person } = await mustFindPerson(request.storage, id);
    if (!staffConfig((await readSetup(request.storage)).setup).fields.qr) {
      throw new HttpError(403, 'Forbidden');
    }
    const key = recordKeys.tenant(request.tenantId).signInQr(id);
    const secret = randomBytes(32).toString('base64url');
    const expiresAt = now() + (invite ? INVITE_DAYS * DAY_MS : QR_MINUTES * 60_000);
    const hash = await sha256Hex(secret);
    // An invitation keeps the sign-in record's generation as it is now, so any act that mints a new one
    // (a password, a lock, a code, passkeys removed) closes it; a person with no record is given none,
    // and an invitation with none opens nothing.
    const signIn = invite
      ? await readSignIn(request.storage, normaliseSignInName(person.code))
      : null;
    const generation = signIn?.user.employeeId === id ? signIn.user.generation : undefined;
    const record = invite
      ? {
          hash,
          expiresAt,
          invite: true as const,
          ...(generation === undefined ? {} : { generation }),
        }
      : { hash, expiresAt };
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const last = await readQr(request.storage, id);
      if ((await request.storage.putRecord(key, record, last ? last.tag : null)) !== 'moved') {
        // The act alone: neither the secret nor its hash is in the memo.
        entry.saved(null, null);
        const code = clientCodeSchema.parse(request.headers[CLIENT_HEADER]);
        const link = invite ? inviteLink(code, id, secret) : qrLink(code, id, secret);
        return { link, expiresAt };
      }
    }
    throw new CStorageError(412, 'the QR record moved on every attempt to be replaced');
  }

  app.post(
    signInRoutes.issueQr(':id'),
    { ...forClient, config: { audit: 'employee.qr' } },
    async (request) => await issueOneTime(request, await signedIn(request), false),
  );

  /** The owner's invitation: the QR code's record with a longer life and a mark, entered as its own act. */
  app.post(
    signInRoutes.issueInvite(':id'),
    { ...forClient, config: { audit: 'employee.invite' } },
    async (request) => await issueOneTime(request, await signedIn(request), true),
  );

  /** The person a root's call names, for their passkeys: the root alone, the person in this company,
   * and the company's switch on (404 where passkeys are off). */
  async function passkeysOf(request: FastifyRequest, who: Who) {
    mustBeRoot(who);
    await mustNotBeOwner(request.storage, idOf(request));
    const { record: person } = await mustFindPerson(request.storage, idOf(request));
    if (!staffConfig((await readSetup(request.storage)).setup).fields.passkey) {
      throw new HttpError(404, 'Not found');
    }
    return person;
  }

  /** How many passkeys a person holds, the root's alone. */
  app.get(
    signInRoutes.employeePasskeys(':id'),
    exempt('a count changes no client’s data', forClient),
    async (request) => {
      const { id } = await passkeysOf(request, await signedIn(request));
      const held = await readOwnPasskeys(request.storage, id);
      return { count: held?.record.passkeys.length ?? 0 };
    },
  );

  /** Every passkey of a person removed, the root's alone, for a lost phone: the passkeys go first,
   * so a failure after leaves them refused, then the person's sessions end as an archive's do. The
   * root's own session stands; the password stays. */
  app.delete(
    signInRoutes.employeePasskeys(':id'),
    { ...forClient, config: { audit: 'employee.passkeysRemove' } },
    async (request) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      const person = await passkeysOf(request, who);
      await removeAllOwnPasskeys(request.storage, person.id);
      entry.saved(null, null);
      await endSessionsOf(request.storage, person);
      return { count: 0 };
    },
  );
}
