import { randomBytes } from 'node:crypto';
import {
  clientCodeSchema,
  CLIENT_HEADER,
  DAY_MS,
  INVITE_DAYS,
  inviteLink,
  QR_MINUTES,
  qrLink,
  setEmailRequestSchema,
  sha256Hex,
  signInRoutes,
  staffConfig,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { conflict, forbidden, HttpError, parse } from '../errors';
import { entryOf, guarded, rootOnly } from '../guard';
import { mustNotBeOwner } from '../records/owner';
import { readOwnPasskeys, removeAllOwnPasskeys } from '../records/passkeys';
import { claimEmail } from '../records/sign-ins';
import { changePerson, docOf, mustFindPerson } from '../records/staff-list';
import {
  readEmailClaim,
  readPersonSignIn,
  readSetup,
  removeEmailClaim,
  replaceQr,
} from '../records/staff-records';
import { type Deps, idOf } from './request';
import { answered, endSessionsOf, mustClaim, unchanged } from './staff';

/** A one-time sign-in written for `id`: 32 random bytes of which only the hash is kept, in the one record
 * under that id, replacing the last over the tag it was read at (a QR code and an invitation replace each
 * other: one live secret at most). `generation`, where given, is the sign-in record's as it is now, which the
 * secret opens only while the record holds; `current` reads that record's. The secret is in the answer's link
 * and nowhere else: never in an entry, never in an error. */
export async function writeOneTime(
  request: FastifyRequest,
  {
    id,
    now,
    invite,
    generation,
    current,
  }: {
    id: string;
    now: () => number;
    invite: boolean;
    generation?: string;
    current: () => Promise<string>;
  },
) {
  const secret = randomBytes(32).toString('base64url');
  const expiresAt = now() + (invite ? INVITE_DAYS * DAY_MS : QR_MINUTES * 60_000);
  const record = {
    hash: await sha256Hex(secret),
    expiresAt,
    ...(invite ? { invite: true as const } : {}),
    ...(generation === undefined ? {} : { generation }),
  };
  const was = await replaceQr(request.storage, id, record);
  // Whether the one written over could still have signed them in: not spent (its record would be
  // gone), not past its time, and one that keeps a generation not closed by an act since (an
  // invitation with none opens nothing).
  const replaced =
    was !== null &&
    was.expiresAt > now() &&
    ((!was.invite && was.generation === undefined) || was.generation === (await current()));
  const code = clientCodeSchema.parse(request.headers[CLIENT_HEADER]);
  const link = invite ? inviteLink(code, id, secret) : qrLink(code, id, secret);
  return { link, expiresAt, ...(replaced ? { replaced: true as const } : {}) };
}

/** How a person signs in besides a password: an email, and a QR code. */
export function registerStaffSignIns(app: FastifyInstance, { now }: Pick<Deps, 'now'>) {
  /** An email given, changed or taken back: the root's alone, and only while the company has the
   * email sign-in on (403 otherwise). The new email is claimed first, the
   * person is written with it over the tag they were read at, and the old record is removed after, so
   * the old email is free again. A version that moved gives the claim back and answers 409 with the
   * person. No mail is sent whatever the answer. */
  app.put(
    signInRoutes.email(':id'),
    guarded(rootOnly, { audit: 'employee.email', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const id = idOf(request);
      const body = parse(setEmailRequestSchema, request.body);
      const { storage } = request;
      const found = await mustFindPerson(storage, id);
      if (!staffConfig((await readSetup(storage)).setup).fields.email) {
        throw forbidden();
      }
      const before = found.record.email ?? null;
      if (body.email === before) return await unchanged(request, entry, id);
      if (body.version !== found.v) throw conflict(await docOf(storage, found));
      // The old email's record, read before the new one is claimed: it is removed over this tag
      // alone, so a claim of the same email made since (a change back) is never removed.
      const old = before === null ? null : await readEmailClaim(storage, before);
      const claim =
        body.email === null ? null : mustClaim(await claimEmail(storage, body.email, id, now));
      const changed = await changePerson(request, id, body.version, ({ email: _was, ...person }) =>
        body.email === null ? person : { ...person, email: body.email },
      ).catch(async (error: unknown) => {
        if (claim && error instanceof HttpError) {
          await removeEmailClaim(storage, body.email!, claim.tag);
        }
        throw error;
      });
      const answer = await answered(request, entry, changed);
      if (old?.claim.employeeId === id) await removeEmailClaim(storage, before!, old.tag);
      return answer;
    },
  );

  /** A one-time sign-in for one person, the root's alone and only while the company has the QR switch
   * on; `writeOneTime` makes it. */
  async function issueOneTime(request: FastifyRequest, invite: boolean) {
    const entry = entryOf(request);
    const id = idOf(request);
    await mustNotBeOwner(request.storage, id);
    await mustFindPerson(request.storage, id);
    if (!staffConfig((await readSetup(request.storage)).setup).fields.qr) {
      throw forbidden();
    }
    // An invitation keeps the sign-in record's generation as it is now, so any act that mints a new one
    // (a password, a lock, passkeys removed) closes it; a change of code does not. A person with no
    // record yet holds the empty one's generation, which the first password or press changes.
    const generation = async () => (await readPersonSignIn(request.storage, id)).user.generation;
    const { link, ...issued } = await writeOneTime(request, {
      id,
      now,
      invite,
      ...(invite ? { generation: await generation() } : {}),
      current: generation,
    });
    // The act alone: neither the secret nor its hash is in the memo.
    entry.saved(null, null);
    return { link, ...issued };
  }

  app.post(
    signInRoutes.issueQr(':id'),
    guarded(rootOnly, { audit: 'employee.qr', target: ':id' }),
    async (request) => await issueOneTime(request, false),
  );

  /** The owner's invitation: the QR code's record with a longer life and a mark, entered as its own act. */
  app.post(
    signInRoutes.issueInvite(':id'),
    guarded(rootOnly, { audit: 'employee.invite', target: ':id' }),
    async (request) => await issueOneTime(request, true),
  );

  /** The person a root's call names, for their passkeys: the root alone, the person in this company,
   * and the company's switch on (404 where passkeys are off). */
  async function passkeysOf(request: FastifyRequest) {
    await mustNotBeOwner(request.storage, idOf(request));
    const { record: person } = await mustFindPerson(request.storage, idOf(request));
    if (!staffConfig((await readSetup(request.storage)).setup).fields.passkey) {
      throw new HttpError(404, 'Not found');
    }
    return person;
  }

  /** How many passkeys a person holds, the root's alone. */
  app.get(signInRoutes.employeePasskeys(':id'), guarded(rootOnly), async (request) => {
    const { id } = await passkeysOf(request);
    const held = await readOwnPasskeys(request.storage, id);
    return { count: held?.record.passkeys.length ?? 0 };
  });

  /** Every passkey of a person removed, the root's alone, for a lost phone: the passkeys go first,
   * so a failure after leaves them refused, then the person's sessions end as an archive's do. The
   * root's own session stands; the password stays. */
  app.delete(
    signInRoutes.employeePasskeys(':id'),
    guarded(rootOnly, { audit: 'employee.passkeysRemove', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const person = await passkeysOf(request);
      await removeAllOwnPasskeys(request.storage, person.id);
      entry.saved(null, null);
      await endSessionsOf(request.storage, person);
      return { count: 0 };
    },
  );
}
