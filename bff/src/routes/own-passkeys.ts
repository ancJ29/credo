import {
  clientAddress,
  CLIENT_HEADER,
  clientCodeSchema,
  deviceNameOf,
  idSchema,
  ownPasskeyAddRequestSchema,
  ownPasskeyOptionsRequestSchema,
  passkeyRenameRequestSchema,
  type OwnPasskeyListReply,
  type StoredPasskey,
  passkeySignInRequestSchema,
  sha256Hex,
  type SessionReplyBody,
  signInRoutes,
  staffConfig,
} from '@credo/shared';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';
import { createChallenges } from '../calling/challenge';
import {
  authenticationOptions,
  OPERATORS_RP_NAME,
  registrationOptions,
  relyingOn,
  storedPasskey,
  verifiedAuthentication,
  verifiedRegistration,
} from '../calling/passkeys';
import { forbidden, HttpError, parse, unauthorized } from '../errors';
import { anyPerson, entryOf, guarded, openInCompany, whoOf } from '../guard';
import { ROOT_NAME } from '../records/clients';
import { readConfig } from '../records/config';
import {
  addOwnPasskey,
  readOwnPasskeys,
  removeOwnPasskey,
  renameOwnPasskey,
  spendOwnPasskey,
} from '../records/passkeys';
import { passkeyHandle, readOwnerId } from '../records/owner';
import { waitKeyFrom } from '../records/sign-in-wait';
import { readEmployee } from '../records/staff-list';
import { readPersonSignIn, readRootSignIn, readSetup } from '../records/staff-records';
import { mustKnowPassword } from './current-password';
import { codeOf, deviceOf, paramsOf, type SignedIn } from './request';
import { BEFORE_SIGN_IN, type SignInDeps } from './sign-in';

const ADDS_OWN =
  'each person adds a passkey of their own, the current password asked in the handler, or of who holds none a session of the last `ADD_FRESH_MS`';
const KEEPS_OWN = 'each person keeps the passkeys they hold, and none else’s';

/** How long after its issue the session of a person who holds no password may still add a passkey: a
 * first passkey has nothing to touch and there is no password to ask, so the sign-in itself must be
 * recent. */
const ADD_FRESH_MS = 10 * 60 * 1000;

/** A passkey as its owner is shown it: no secret, its name (none where the browser named no device:
 * the screen then reads the day it was added) and whether it is the one that signed the session in. */
const itemOf = (current: string | null) => (passkey: StoredPasskey) => ({
  id: passkey.id,
  name: passkey.name ?? null,
  addedAt: passkey.addedAt,
  lastUsedAt: passkey.lastUsedAt,
  current: passkey.id === current,
});

/**
 * A company's person adds their own passkey: the options, then the add, both behind a session and
 * the company's switch (404 where passkeys are off, the root's too). Whoever holds a password gives it
 * to the options, whatever way they signed in, and the token minted there is the add's proof; whoever
 * holds none needs a session issued in the last `ADD_FRESH_MS` at both, else a 403. The ceremony is checked against the company's own address,
 * made from `APP_ORIGIN` and the code the call names, never the request's host. A person's passkeys
 * are one record under their id (the company's own for the root).
 */
export function registerOwnPasskeyRoutes(
  app: FastifyInstance,
  {
    now,
    origin,
    serviceKey,
    viewOf,
    signInAs,
    renewed,
  }: SignInDeps & {
    /** The address the operator opens (`APP_ORIGIN`), from which a company's own is made. */
    origin: string;
  },
) {
  const challenges = createChallenges({ serviceKey, now });

  /** Whom an add's token opens for: this person, and only while their sign-in record holds the
   * generation it was minted at, so a password changed since closes it. */
  const adderOf = (request: FastifyRequest, who: SignedIn, handle: string) =>
    `${request.tenantId}.${handle}.${who.signIn.user.generation}`;

  /** The company's own address as a browser opens it: the origin of `clientAddress`. */
  const relyingOf = (request: FastifyRequest) =>
    relyingOn(
      new URL(clientAddress(origin, clientCodeSchema.parse(request.headers[CLIENT_HEADER]))).origin,
    );

  const waitKey = waitKeyFrom(serviceKey);

  /** A 403 for a session issued longer ago than `ADD_FRESH_MS`: asked of who holds no password. */
  function mustBeFresh(who: SignedIn) {
    if (now() - who.issuedAt > ADD_FRESH_MS) throw forbidden();
  }

  /** A 404 where the company has passkeys switched off. */
  async function mustBeOn(request: FastifyRequest) {
    if (!(await isOn(request))) throw new HttpError(404, 'Not found');
  }

  /** Whether the company has passkeys on, as its operator set them: the served setup holds the
   * operator's methods over its own. */
  async function isOn(request: FastifyRequest) {
    const { setup } = await readSetup(request.storage);
    return staffConfig(setup).fields.passkey;
  }

  /** The company's plain name, from its settings, which a new passkey is made for. */
  async function nameOf(request: FastifyRequest) {
    const doc = await readConfig(request.storage, codeOf(request));
    return doc?.config.name ?? OPERATORS_RP_NAME;
  }

  /** Whom a passkey's handle signs in: the root by the company's own id, a person by their id, each
   * still named by their sign-in record; null where it names no one who may sign in. */
  async function holder({ tenantId, storage }: FastifyRequest, handle: string) {
    const person = handle === tenantId ? null : await readEmployee(storage, handle);
    if (handle !== tenantId && !person) return null;
    // A passkey under her person's id opens nothing: hers sit under the company's id.
    if (person && (await readOwnerId(storage)) === person.id) return null;
    const name = person ? person.id : ROOT_NAME;
    const found = person
      ? await readPersonSignIn(storage, person.id)
      : await readRootSignIn(storage);
    const view = found ? await viewOf(storage, name, found.user, { person }) : null;
    if (!found || !view) return null;
    return { name, generation: found.user.generation, view };
  }

  app.post(
    signInRoutes.passkeyOptions,
    guarded(openInCompany(BEFORE_SIGN_IN), { exempt: 'a sign-in changes no client’s data' }),
    async (request) => {
      await mustBeOn(request);
      const options = await authenticationOptions(relyingOf(request));
      return { options, token: challenges.mint(options.challenge, 'sign-in', request.tenantId) };
    },
  );

  /**
   * A passkey signs in the person it was made for, nothing typed. Every refusal is the same 401:
   * no company switch on, a challenge spent, ended or made for another company or purpose, a handle
   * naming no person who may sign in, a passkey the person does not hold, an answer the library
   * refuses. The challenge is spent and the counter moved in one write over the record's tag, before
   * the session is issued.
   */
  app.post(
    signInRoutes.passkeySignIn,
    guarded(openInCompany(BEFORE_SIGN_IN), { exempt: 'a sign-in changes no client’s data' }),
    async (request): Promise<SessionReplyBody> => {
      const device = deviceOf(request);
      const body = parse(passkeySignInRequestSchema, request.body);
      const answer = body.response as unknown as AuthenticationResponseJSON;
      const challenge = challenges.open(body.token, 'sign-in', request.tenantId);
      const given = z.string().safeParse(answer.response.userHandle);
      // The handle a passkey keeps is the person's minted id, or the company's own for the root:
      // anything that is no id is the one 401 and never a record key.
      const handle = idSchema.safeParse(
        given.success ? Buffer.from(given.data, 'base64url').toString() : '',
      );
      if (!challenge || !handle.success || !(await isOn(request))) throw unauthorized();
      const held = await holder(request, handle.data);
      if (!held) throw unauthorized();
      const relying = relyingOf(request);
      const spent = await spendOwnPasskey(
        request.storage,
        handle.data,
        answer.id,
        await sha256Hex(challenge),
        now,
        (passkey) => verifiedAuthentication(relying, answer, challenge, passkey),
      );
      if (spent === 'refused') throw unauthorized();
      return await signInAs(request, device, { ...held, passkey: answer.id });
    },
  );

  app.post(
    signInRoutes.ownPasskeyOptions,
    guarded(anyPerson(ADDS_OWN), { exempt: 'a passkey’s options change no client’s data' }),
    async (request) => {
      const who = whoOf(request);
      await mustBeOn(request);
      const { current } = parse(ownPasskeyOptionsRequestSchema, request.body ?? {});
      // Before the token, and so before the device makes anything: a refused add leaves no passkey
      // behind on a person's phone.
      if (who.signIn.user.passwordHash) {
        if (current === undefined) throw forbidden();
        await mustKnowPassword(request, who, current, { waitKey, now });
      } else {
        mustBeFresh(who);
      }
      const handle = passkeyHandle(who, request.tenantId);
      const held = await readOwnPasskeys(request.storage, handle);
      const options = await registrationOptions(
        relyingOf(request),
        { id: handle, name: who.name },
        held?.record.passkeys ?? [],
        await nameOf(request),
      );
      return {
        options,
        token: challenges.mint(options.challenge, 'own-add', adderOf(request, who, handle)),
      };
    },
  );

  app.post(
    signInRoutes.ownPasskeyAdd,
    guarded(anyPerson(ADDS_OWN), { audit: 'employee.passkey', target: 'self' }),
    async (request, reply) => {
      const who = whoOf(request);
      const entry = entryOf(request);
      await mustBeOn(request);
      // Who holds a password proved it for the token, which opens for this person alone.
      if (!who.signIn.user.passwordHash) mustBeFresh(who);
      const handle = passkeyHandle(who, request.tenantId);
      const body = parse(ownPasskeyAddRequestSchema, request.body);
      const challenge = challenges.open(body.token, 'own-add', adderOf(request, who, handle));
      if (!challenge) throw new HttpError(400, 'Bad request');
      const credential = await verifiedRegistration(relyingOf(request), body.response, challenge);
      if (!credential) throw new HttpError(400, 'Bad request');
      const outcome = await addOwnPasskey(
        request.storage,
        handle,
        storedPasskey(credential, now(), deviceNameOf(request.headers['user-agent'])),
      );
      if (outcome === 'duplicate') throw new HttpError(400, 'Bad request');
      entry.saved(null, null);
      return reply.status(201).send();
    },
  );

  app.get(
    signInRoutes.ownPasskeys,
    guarded(anyPerson('each person sees the passkeys they hold')),
    async (request): Promise<OwnPasskeyListReply> => {
      const who = whoOf(request);
      await mustBeOn(request);
      const held = await readOwnPasskeys(request.storage, passkeyHandle(who, request.tenantId));
      return { passkeys: (held?.record.passkeys ?? []).map(itemOf(who.passkey)) };
    },
  );

  /**
   * One's own passkey removed, by the session alone: an add can let a thief in, a removal only takes
   * a way in away, and the password stays. The passkey goes first, so a failure after leaves it
   * refused; then the sign-in record's new generation ends every other session of the person, and
   * this device gets the one that replaces its own. A passkey the person does not hold is a 404.
   */
  app.delete(
    signInRoutes.ownPasskey(':id'),
    guarded(anyPerson(KEEPS_OWN), { audit: 'employee.passkeyRemove', target: 'self' }),
    async (
      request,
    ): Promise<{ passkeys: OwnPasskeyListReply['passkeys']; session: SessionReplyBody }> => {
      const who = whoOf(request);
      const entry = entryOf(request);
      const device = deviceOf(request);
      await mustBeOn(request);
      const id = paramsOf(request).id;
      const left = await removeOwnPasskey(
        request.storage,
        passkeyHandle(who, request.tenantId),
        id,
      );
      if (left === null) throw new HttpError(404, 'Not found');
      const session = await renewed(request, who, device, entry, {
        ...who.signIn.user,
        generation: randomUUID(),
      });
      return { passkeys: left.map(itemOf(who.passkey)), session };
    },
  );

  /**
   * One's own passkey renamed, by the session alone: a rename lets no one in and takes no way in
   * away. A passkey the person does not hold is a 404, as is a company with passkeys off.
   */
  app.put(
    signInRoutes.ownPasskey(':id'),
    guarded(anyPerson(KEEPS_OWN), { audit: 'employee.passkeyRename', target: 'self' }),
    async (request): Promise<OwnPasskeyListReply> => {
      const who = whoOf(request);
      const entry = entryOf(request);
      await mustBeOn(request);
      const id = paramsOf(request).id;
      const { name } = parse(passkeyRenameRequestSchema, request.body);
      const held = await renameOwnPasskey(
        request.storage,
        passkeyHandle(who, request.tenantId),
        id,
        name,
      );
      if (held === null) throw new HttpError(404, 'Not found');
      entry.saved(null, null);
      return { passkeys: held.map(itemOf(who.passkey)) };
    },
  );
}
