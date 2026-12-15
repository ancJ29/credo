import { randomUUID } from 'node:crypto';
import {
  changeOwnPasswordRequestSchema,
  isDeleted,
  type MeReplyBody,
  normaliseSignInName,
  phoneOfName,
  recordKeys,
  ROOT_NAME,
  ROUTES,
  type SessionReplyBody,
  sha256Hex,
  type SignInMethodsReply,
  signInQrRequestSchema,
  signInRequestSchema,
  signInRoutes,
  signUpKeyRequestSchema,
  staffConfig,
  type StoredUser,
  waitAfter,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Entry } from '../audit';
import { constantTimeEqual } from '../calling/constant-time';
import { hashPassword, verifyAgainstNobody, verifyPassword } from '../calling/password';
import { forbidden, HttpError, parse, unauthorized } from '../errors';
import { anyPerson, entryOf, guarded, openInCompany, whoOf } from '../guard';
import { firstSetupTold } from '../records/first-setup';
import { readOwnerId, readOwnerPerson } from '../records/owner';
import { readOwnerPhone } from '../records/owner-phone';
import type { TenantStorage } from '../records/records';
import { readSignInMethods } from '../records/sign-in-methods';
import { clearWait, countTry, waitKeyFrom } from '../records/sign-in-wait';
import { readSignUpKey } from '../records/sign-up-key';
import { readEmployee, readStaff } from '../records/staff-list';
import {
  readEmailClaim,
  readQr,
  readSetup,
  readPersonSignIn,
  readRootSignIn,
  startGeneration,
} from '../records/staff-records';
import { deviceOf, type Handed, type SignedIn, userViewOf, type Who } from './request';

/** What the routes that sign a person in are handed, these and the passkeys'. */
export type SignInDeps = {
  now: () => number;
  /** The BFF's own service key, which the names that wait are hashed under and the challenges are
   * signed under. */
  serviceKey: string;
  /** Who a sign-in record names, as the app shows and checks them, or null for no one. */
  viewOf: (
    storage: TenantStorage,
    name: string,
    user: StoredUser,
    handed?: Handed,
  ) => Promise<Who | null>;
  /** The root's view, which is never none. */
  rootViewOf: (storage: TenantStorage, name: string, user: StoredUser) => Promise<Who>;
  /** The one ending of every way in: the device's kept session ended, a new one issued to it, and
   * the person answered. */
  signInAs: (
    request: FastifyRequest,
    device: string,
    as: { name: string; generation: string; view: Who; passkey?: string | null },
  ) => Promise<SessionReplyBody>;
  /** The person's sign-in record written anew, ending their other sessions, and the session that
   * replaces the one this device held. */
  renewed: (
    request: FastifyRequest,
    who: SignedIn,
    device: string,
    entry: Entry,
    changed: StoredUser,
  ) => Promise<SessionReplyBody>;
};

/** Why the routes that sign a person in ask no one first. */
export const BEFORE_SIGN_IN = 'a person signs in before anyone is signed in to the company';
const SIGN_IN_EXEMPT = 'a sign-in changes no client’s data';

/** The 429 of a name that must wait, in the shape `waitReplySchema` says. */
const waitError = (waitSeconds: number) => new HttpError(429, 'Wait', { waitSeconds });

/** The stored account if the password is theirs. An unknown account still spends a check, so it
 * takes as long as a wrong password. */
async function checked<T extends { passwordHash: string }>(account: T | null, password: string) {
  if (!account) return await verifyAgainstNobody(password);
  return (await verifyPassword(password, account.passwordHash)) ? account : null;
}

/** Whether `password` is the one a sign-in record holds. A record with none (a person who has only
 * come in by a QR code) still spends the check, so it takes as long as a wrong one. */
async function holdsPassword(user: StoredUser, password: string) {
  if (!user.passwordHash) {
    await verifyAgainstNobody(password);
    return false;
  }
  return await verifyPassword(password, user.passwordHash);
}

/** A name no person is ever given, which an unknown code's decoy read is made of: a well-formed id that
 * no one mints, so the read finds nothing and costs what a person's does. */
const NOBODY = '0'.repeat(26);

/** The sign-in record a typed name opens, and whose it is: the root's, or the record of the person the
 * typed code or email names, read by their id. A code is looked up in the staff list only here, where a
 * person typed it; the record, the wait and the session it ends in hang on the person's id. A code name
 * reads only the ways-to-sign-in part of the settings record, never the staff setup's, so the root still
 * signs in when the setup does not parse; a record the store cannot give is the 503, which stops the root
 * too. Where code + password is off a code name is no one's, and where the email sign-in is off an email
 * names no one (the setup read for it is handed on): the same refusal as an unknown name, its password
 * check still spent and its try still counted, so neither the answer nor its time says which. An unknown
 * code reads one more record, a decoy, as a known one reads the person's, so the reads are the same. No
 * mail is ever sent to an email, so it proves nothing but that the root gave it. */
async function accountOf(storage: TenantStorage, typed: string) {
  // The root's record is read for every typed name, so the time taken says nothing of whether
  // the name is hers. Her one account answers to "root", her phone number, her code and her
  // email, and the wrong tries count under "root" whichever of them was typed.
  const root = await readRootSignIn(storage);
  // Every company has a root: a store that holds none is not this company's, and names no one.
  if (!root) return { name: typed, found: null, handed: {} };
  const owner = await readOwnerPerson(storage, root.user.employeeId);
  if (!typed.includes('@')) {
    const { methods } = await readSignInMethods(storage);
    if (!methods.code) return { name: typed, found: null, handed: {} };
    // The owner of a company that signed itself up signs in by her phone number, typed in any
    // form. It is read before any code, so a person whose code is the same digits never shuts
    // her out.
    const phone = phoneOfName(typed);
    const hers =
      (phone !== null && phone === (await readOwnerPhone(storage))) ||
      (owner !== null && normaliseSignInName(owner.code) === typed);
    if (hers) return { name: ROOT_NAME, found: root, handed: owner ? { person: owner } : {} };
    // A deleted person's code may be held by somebody else now: it names the person who is not deleted.
    const person = (await readStaff(storage)).find(
      ({ record }) => !isDeleted(record) && normaliseSignInName(record.code) === typed,
    )?.record;
    const own = await readPersonSignIn(storage, person?.id ?? NOBODY);
    // The root typed by her name is no person of the list: she is the record already read.
    if (typed === ROOT_NAME)
      return { name: typed, found: root, handed: owner ? { person: owner } : {} };
    return person
      ? { name: person.id, found: own, handed: { person } }
      : { name: typed, found: null, handed: {} };
  }
  const setup = await readSetup(storage);
  const none = { name: typed, found: null, handed: { setup } };
  if (!staffConfig(setup.setup).fields.email) return none;
  const claim = await readEmailClaim(storage, typed);
  const person = claim ? await readEmployee(storage, claim.claim.employeeId) : null;
  if (!person || person.email !== typed) return none;
  // Her email opens her one account, the root's record, never a record of her person.
  if (root.user.employeeId === person.id) {
    return { name: ROOT_NAME, found: root, handed: { setup, person } };
  }
  return {
    name: person.id,
    found: await readPersonSignIn(storage, person.id),
    handed: { setup, person },
  };
}

/**
 * A company's person signs in (by a name and a password, a QR code's link or the key a sign-up left
 * on its owner's phone), reads who they are, changes their own password and signs out; and what the
 * door may know before any of it. Each way in ends in `signInAs`. The passkeys' are a file of their
 * own (`own-passkeys.ts`).
 */
export function registerSignInRoutes(
  app: FastifyInstance,
  {
    now,
    serviceKey,
    viewOf,
    rootViewOf,
    signInAs,
    renewed,
    endKept,
  }: SignInDeps & {
    /** Ends the session the call's handle names, where it sends one. */
    endKept: (request: FastifyRequest) => Promise<void>;
  },
) {
  /** The key a sign-in wait's name is hashed under, derived once from the service key. */
  const waitKey = waitKeyFrom(serviceKey);

  app.post(
    ROUTES.signIn,
    guarded(openInCompany(BEFORE_SIGN_IN), { exempt: SIGN_IN_EXEMPT }),
    async (request): Promise<SessionReplyBody> => {
      const device = deviceOf(request);
      const body = parse(signInRequestSchema, request.body);
      const typed = normaliseSignInName(body.name);
      const { name, found, handed } = await accountOf(request.storage, typed);
      const counted = await countTry(request.storage, waitKey, name, now);
      if ('refused' in counted) throw waitError(counted.refused);
      // A person the root has not given a password yet has no sign-in to check against.
      const account = found?.user.passwordHash
        ? { ...found.user, passwordHash: found.user.passwordHash }
        : null;
      const user = await checked(account, body.password);
      // One answer for an unknown name, a wrong password and a person who left: which part was
      // wrong is not said.
      const view = user ? await viewOf(request.storage, name, user, handed) : null;
      if (!user || !view) {
        const seconds = waitAfter(counted.wrong);
        throw seconds > 0 ? waitError(seconds) : new HttpError(401, 'Wrong name or password');
      }
      await clearWait(request.storage, waitKey, name);
      return await signInAs(request, device, { name, generation: user.generation, view });
    },
  );

  /** A phone opening a QR code's link. Every refusal is the same 401, which says only that the code
   * is not good: a wrong secret, one used before or past its time, a company that turned the QR
   * sign-in off, a person who left. The record is removed over the tag it was read at before the
   * session is issued, so two phones opening one code sign in one. An invitation (the same record,
   * marked) also ends the person's other sign-ins: its press writes a fresh generation first, so a
   * stranger who pressed a forwarded link is put out by the person's own press of a new one. An
   * invitation also opens only while the sign-in record holds the generation it was made at. */
  app.post(
    signInRoutes.qr,
    guarded(openInCompany(BEFORE_SIGN_IN), { exempt: SIGN_IN_EXEMPT }),
    async (request): Promise<SessionReplyBody> => {
      const device = deviceOf(request);
      const body = parse(signInQrRequestSchema, request.body);
      const { tenantId, storage } = request;
      const held = await readQr(storage, body.id);
      const opened = held ? await sha256Hex(body.secret) : '';
      const person = held ? await readEmployee(storage, body.id) : null;
      // A code an older release made for the owner opens nothing: her one account is the root's.
      const isOwner = held ? (await readOwnerId(storage)) === body.id : false;
      if (
        !held ||
        !person ||
        isOwner ||
        held.qr.expiresAt <= now() ||
        !constantTimeEqual(Buffer.from(held.qr.hash), Buffer.from(opened))
      ) {
        throw unauthorized();
      }
      // The person and the setup are read once and handed on to the view.
      const setup = await readSetup(storage);
      if (!staffConfig(setup.setup).fields.qr) throw unauthorized();
      // The person's record by their id: a code changed meanwhile changes nothing here.
      const found = await readPersonSignIn(storage, person.id);
      const view = await viewOf(storage, person.id, found.user, { person, setup });
      if (!view) throw unauthorized();
      // An invitation opens only while the sign-in record is as it was when it was made: a new
      // password, a lock or removed passkeys have changed it: a new code does not, the record being the person's. One made with none opens nothing.
      if (held.qr.invite && held.qr.generation !== found.user.generation) throw unauthorized();
      if (
        (await storage.removeRecord(recordKeys.tenant(tenantId).signInQr(body.id), held.tag)) ===
        'moved'
      ) {
        throw unauthorized();
      }
      const signed = held.qr.invite ? await startGeneration(storage, person.id) : found.user;
      return await signInAs(request, device, {
        name: person.id,
        generation: signed.generation,
        view,
      });
    },
  );

  /** The key a company's sign-up left on its owner's phone, traded for the root's sign-in. Every
   * refusal is the same 401, which says only that the key is not good: no key held (a company credo
   * made, or one already traded), a wrong secret, past its 7 days, or the root's password changed
   * since the approval. The record is removed over the tag it was read at before the session is
   * issued, so two phones holding one secret sign in one. The secret and its hash are in no answer,
   * entry or log line. */
  app.post(
    signInRoutes.signUpKey,
    guarded(openInCompany(BEFORE_SIGN_IN), { exempt: SIGN_IN_EXEMPT }),
    async (request): Promise<SessionReplyBody> => {
      const device = deviceOf(request);
      const body = parse(signUpKeyRequestSchema, request.body);
      const { tenantId, storage } = request;
      const held = await readSignUpKey(storage);
      const opened = held ? await sha256Hex(body.secret) : '';
      const found = held ? await readRootSignIn(storage) : null;
      if (
        !held ||
        !found ||
        held.key.expiresAt <= now() ||
        found.user.generation !== held.key.generation ||
        !constantTimeEqual(Buffer.from(held.key.hash), Buffer.from(opened))
      ) {
        throw unauthorized();
      }
      const view = await rootViewOf(storage, ROOT_NAME, found.user);
      if (
        (await storage.removeRecord(recordKeys.tenant(tenantId).signUpKey, held.tag)) === 'moved'
      ) {
        throw unauthorized();
      }
      const { generation } = found.user;
      return await signInAs(request, device, { name: ROOT_NAME, generation, view });
    },
  );

  /** What the door may know before anyone signs in: which of the company's four sign-in methods are
   * on, as the operator set them, and nothing else of its setup.
   * A read, so it changes nothing and needs no exemption. */
  app.get(
    signInRoutes.methods,
    guarded(openInCompany('the sign-in page asks which methods are on before anyone signs in')),
    async (request): Promise<SignInMethodsReply> => {
      const { methods: held } = await readSignInMethods(request.storage);
      // Named one by one: a field a later version added to the part is not sent to anyone.
      const methods = { code: held.code, email: held.email, qr: held.qr, passkey: held.passkey };
      // Said only where it is true, so every other company's answer is byte for byte what it was.
      const signedUp = (await readOwnerPhone(request.storage)) !== null;
      return signedUp ? { ...methods, ownerPhone: true } : methods;
    },
  );

  /** One's own password, the current one first. A new generation signs the person out of every other
   * device; this device gets the session that replaces the one it held. Every write of a sign-in
   * record mints a generation, so a record that moved since the session read it has ended the
   * session: a 401, never a check of the current password against what someone else wrote. */
  app.put(
    signInRoutes.password,
    guarded(
      anyPerson('each person changes their own password, the current one asked in the handler'),
      {
        audit: 'employee.password',
        target: 'self',
      },
    ),
    async (request): Promise<SessionReplyBody> => {
      const who = whoOf(request);
      const entry = entryOf(request);
      const device = deviceOf(request);
      const body = parse(changeOwnPasswordRequestSchema, request.body);
      const counted = await countTry(request.storage, waitKey, who.signInName, now);
      if ('refused' in counted) throw waitError(counted.refused);
      if (!(await holdsPassword(who.signIn.user, body.current))) {
        const seconds = waitAfter(counted.wrong);
        throw seconds > 0 ? waitError(seconds) : forbidden();
      }
      await clearWait(request.storage, waitKey, who.signInName);
      return await renewed(request, who, device, entry, {
        ...who.signIn.user,
        passwordHash: await hashPassword(body.password),
        passwordAt: now(),
        generation: randomUUID(),
      });
    },
  );

  app.post(
    ROUTES.signOut,
    guarded(openInCompany('a sign-out ends the handle the call sends, whoever it names'), {
      exempt: 'a sign-out changes no client’s data',
    }),
    async (request, reply) => {
      await endKept(request);
      return reply.status(204).send();
    },
  );

  app.get(
    ROUTES.me,
    guarded(anyPerson('each person is told who they are')),
    async (request): Promise<MeReplyBody> => {
      const who = whoOf(request);
      // Told to the owner alone: no one else is asked, and no one else's call reads one record more.
      const firstSetup = await firstSetupTold(request, who);
      return { user: userViewOf(who), ...(firstSetup ? { firstSetup } : {}) };
    },
  );
}
