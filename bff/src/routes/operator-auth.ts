import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  AUTH_HEADER,
  type CStorageClient,
  type ConfirmAct,
  type Confirmation,
  confirmOptionsRequestSchema,
  deviceNameOf,
  joinOptionsRequestSchema,
  joinRequestSchema,
  type OperatorMeReplyBody,
  type OperatorSessionReplyBody,
  passkeyAddRequestSchema,
  type PasskeyListReply,
  passkeyRemoveRequestSchema,
  passkeyRenameRequestSchema,
  passkeyRoutes,
  passkeySignInRequestSchema,
  recordKeys,
  ROUTES,
  sha256Hex,
  type StoredAccount,
  type StoredPasskey,
} from '@credo/shared';
import { type Purpose, createChallenges, spendChallenge } from '../calling/challenge';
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
import { guarded, open, operatorOn, operatorOnly } from '../guard';
import { readAccount, readLiveLink, readRoster } from '../records/operators';
import { rewrite } from '../records/records';
import type { createOperatorSessions } from '../calling/operator-sessions';
import { deviceOf } from './request';

/** Why the operator's ceremony routes ask no one first. */
const CEREMONY = 'an operator signs in or joins before there is a session to ask';

/** What a sign-in answer's user handle may be: a string, or left out. */
const userHandleSchema = z.string().optional();
/** A link used, ended or replaced, or whose operator is gone: said alike. */
const gone = () => new HttpError(404, 'This link is no longer good');

export type OperatorAuthDeps = {
  storage: CStorageClient;
  now: () => number;
  /** The address the operator opens, from `APP_ORIGIN`: every ceremony is checked against it. */
  origin: string;
  /** The BFF's own service key, which the challenges' signing key is derived from. */
  serviceKey: string;
  /** The operator's sessions and the check of them, made by the app. */
  operatorSessions: ReturnType<typeof createOperatorSessions>;
};

/** The operator's passkeys as they are shown, the one that signed this session in marked. */
const listOf = (account: StoredAccount, current: string | null): PasskeyListReply => ({
  passkeys: account.passkeys.map(({ id, name, addedAt, lastUsedAt }) => ({
    id,
    name: name ?? null,
    addedAt,
    lastUsedAt,
    current: id === current,
  })),
});

/** The fresh touch for an act, or a 403: `on` is what the act is on, where the challenge was made for one. */
export type Confirmed = (
  operator: { id: string },
  act: ConfirmAct,
  confirm: Confirmation,
  on?: string,
) => Promise<void>;

/**
 * The operator's sign-in by passkey, the join by a link, one's own passkeys and the session
 * check every operator route runs. Returns that check. Nothing here writes on an options call: the
 * challenge is signed, not stored.
 */
export function registerOperatorAuth(app: FastifyInstance, deps: OperatorAuthDeps) {
  const { storage, now, origin, operatorSessions } = deps;
  const { sessions } = operatorSessions;
  const relying = relyingOn(origin);
  const challenges = createChallenges({ serviceKey: deps.serviceKey, now });
  /** A sign-in ends the session the device's kept handle still names. */
  async function endKept(request: FastifyRequest) {
    const kept = request.headers[AUTH_HEADER];
    if (typeof kept === 'string') await sessions.end(kept);
  }

  async function session(
    request: FastifyRequest,
    operator: { id: string; name: string },
    generation: number,
    passkey: string,
  ): Promise<OperatorSessionReplyBody> {
    const device = deviceOf(request);
    await endKept(request);
    const { authId, expiresAt } = await sessions.issue(
      device,
      operator.id,
      String(generation),
      passkey,
    );
    return { authId, expiresAt, operator };
  }

  /** Writes the account `change` makes of the one read, as {@link rewrite} does. A change that
   * returns no account writes nothing and answers its result. An operator with no account is
   * `missing`. */
  async function updateAccount<T>(
    id: string,
    missing: HttpError,
    change: (account: StoredAccount) => { account: StoredAccount | null; result: T },
  ): Promise<T> {
    return await rewrite(
      storage,
      recordKeys.operatorAccount(id),
      () => readAccount(storage, id),
      (held) => {
        if (!held) throw missing;
        const { account, result } = change(held.account);
        return account ? { next: account, answer: result } : { answer: result };
      },
      'the operator’s account moved on every attempt',
    );
  }

  async function registrationOptionsFor(
    operator: { id: string; name: string },
    held: StoredPasskey[],
    purpose: Extract<Purpose, 'join' | 'add'>,
    subject: string,
  ) {
    const options = await registrationOptions(relying, operator, held, OPERATORS_RP_NAME);
    return { options, token: challenges.mint(options.challenge, purpose, subject) };
  }

  /** The key a registration made, named from the request's header, or a 400: a response the
   * library refuses is the caller's. */
  async function addedRegistration(
    request: FastifyRequest,
    response: unknown,
    expectedChallenge: string,
  ) {
    const credential = await verifiedRegistration(relying, response, expectedChallenge);
    if (!credential) throw new HttpError(400, 'Bad request');
    return storedPasskey(credential, now(), deviceNameOf(request.headers['user-agent']));
  }

  /** A passkey's answer to a challenge, checked against the operator's own passkeys, the origin
   * and the relying party, with user verification; the passkey's counter and last use move on and
   * the challenge is spent in the account, in one write with its tag. Each try reads the account
   * again: a replay that lost the race finds its challenge spent. Only a sign-in (`signsIn`) moves
   * the account's `signedInAt`; a touch for an act leaves it. Returns the account as written.
   * Anything the library refuses is `refuse`'s error, and says no more. */
  async function spendTouch(
    operatorId: string,
    answer: AuthenticationResponseJSON,
    challenge: string,
    refuse: () => HttpError,
    signsIn = false,
  ): Promise<StoredAccount> {
    const spentHash = await sha256Hex(challenge);
    return await rewrite(
      storage,
      recordKeys.operatorAccount(operatorId),
      () => readAccount(storage, operatorId),
      async (held) => {
        const passkey = held?.account.passkeys.find((candidate) => candidate.id === answer.id);
        if (!held || !passkey) throw refuse();
        if (held.account.spent.some((spent) => spent.hash === spentHash)) throw refuse();
        const counter = await verifiedAuthentication(relying, answer, challenge, passkey);
        if (counter === null) throw refuse();
        const account: StoredAccount = {
          ...held.account,
          ...spendChallenge(held.account, passkey, counter, spentHash, now()),
          signedInAt: signsIn ? now() : held.account.signedInAt,
        };
        return { next: account, answer: account };
      },
      'the operator’s account moved on every attempt',
    );
  }

  /** The fresh touch an add or a remove needs, in the same act: a 403 unless it is an answer of one
   * of this operator's own passkeys to a challenge made for this act. */
  const confirmed: Confirmed = async (operator, act, confirm, on) => {
    const challenge = challenges.open(
      confirm.token,
      `confirm-${act}`,
      `${operator.id}:${on ?? ''}`,
    );
    // A touch asked for and not given right: the session stands, the act does not happen.
    if (!challenge) throw forbidden();
    await spendTouch(
      operator.id,
      confirm.response as unknown as AuthenticationResponseJSON,
      challenge,
      forbidden,
    );
  };

  app.post(
    ROUTES.operatorPasskeyOptions,
    guarded(open(CEREMONY), { exempt: 'the operator’s sign-in ceremony changes no client’s data' }),
    async () => {
      const options = await authenticationOptions(relying);
      return { options, token: challenges.mint(options.challenge, 'sign-in') };
    },
  );

  app.post(
    ROUTES.operatorPasskeySignIn,
    guarded(open(CEREMONY), { exempt: 'the operator’s sign-in ceremony changes no client’s data' }),
    async (request): Promise<OperatorSessionReplyBody> => {
      deviceOf(request);
      const body = parse(passkeySignInRequestSchema, request.body);
      const challenge = challenges.open(body.token, 'sign-in');
      const answer = body.response as unknown as AuthenticationResponseJSON;
      // The handle is read under a schema: anything but a string, or none, is the one 401.
      const handle = userHandleSchema.safeParse(answer.response.userHandle);
      if (!handle.success) throw unauthorized();
      const id = handle.data ? Buffer.from(handle.data, 'base64url').toString() : '';
      const line = (await readRoster(storage)).roster.operators.find(
        (operator) => operator.id === id && operator.state === 'active',
      );
      if (!challenge || !line) throw unauthorized();
      const account = await spendTouch(line.id, answer, challenge, unauthorized, true);
      return await session(
        request,
        { id: line.id, name: line.name },
        account.generation,
        answer.id,
      );
    },
  );

  app.post(
    ROUTES.operatorJoinOptions,
    guarded(open(CEREMONY), { exempt: 'the operator’s sign-in ceremony changes no client’s data' }),
    async (request) => {
      const { link } = parse(joinOptionsRequestSchema, request.body);
      const live = await readLiveLink(storage, link, now());
      const { roster } = await readRoster(storage);
      const operator = live && roster.operators.find((line) => line.id === live.link.operatorId);
      if (!live || !operator) throw gone();
      const madeBy = roster.operators.find((line) => line.id === live.link.madeBy)?.name ?? null;
      return {
        ...(await registrationOptionsFor(operator, [], 'join', live.hash)),
        name: operator.name,
        madeBy,
        // A link the terminal made names no maker at all; one whose maker is gone names one that is not there.
        madeByTerminal: live.link.madeBy === null,
      };
    },
  );

  app.post(
    ROUTES.operatorJoin,
    guarded(open(CEREMONY), { exempt: 'the operator’s sign-in ceremony changes no client’s data' }),
    async (request): Promise<OperatorSessionReplyBody> => {
      deviceOf(request);
      const body = parse(joinRequestSchema, request.body);
      const live = await readLiveLink(storage, body.link, now());
      if (!live) throw gone();
      const challenge = challenges.open(body.token, 'join', live.hash);
      if (!challenge) throw new HttpError(400, 'Bad request');
      const passkey = await addedRegistration(request, body.response, challenge);
      // The link goes first, with its tag: of two openings at once, one removes it and the other
      // finds it moved.
      const removed = await storage.removeRecord(recordKeys.operatorLink(live.hash), live.tag);
      if (removed === 'moved') throw gone();
      const generation = await updateAccount(live.link.operatorId, gone(), (account) => {
        const next = live.link.kind === 'replace' ? account.generation + 1 : account.generation;
        return {
          account: {
            ...account,
            passkeys: [passkey],
            linkHash: null,
            spent: [],
            generation: next,
            signedInAt: now(),
          },
          result: next,
        };
      });
      const line = await joined(live.link.operatorId);
      if (!line) throw gone();
      return await session(request, line, generation, passkey.id);
    },
  );

  /** The roster's line for an invited operator made active, written with its tag; null if they
   * are no longer there. */
  async function joined(id: string) {
    return await rewrite(
      storage,
      recordKeys.operatorRoster,
      () => readRoster(storage),
      ({ roster }) => {
        const line = roster.operators.find((operator) => operator.id === id);
        if (!line) return { answer: null };
        const who = { id: line.id, name: line.name };
        if (line.state === 'active') return { answer: who };
        const operators = roster.operators.map((operator) =>
          operator === line ? { ...line, state: 'active' as const, joinedAt: now() } : operator,
        );
        return { next: { operators }, answer: who };
      },
      'the roster moved on every attempt',
    );
  }

  app.post(
    ROUTES.operatorSignOut,
    guarded(open(CEREMONY), { exempt: 'the operator’s sign-in ceremony changes no client’s data' }),
    async (request, reply) => {
      const handle = request.headers[AUTH_HEADER];
      if (typeof handle === 'string') await sessions.end(handle);
      return reply.status(204).send();
    },
  );

  app.get(ROUTES.operatorMe, guarded(operatorOnly), (request): OperatorMeReplyBody => {
    // The operator as the answers show them: the id and the name, never the account.
    const { id, name } = operatorOn(request);
    return { operator: { id, name } };
  });

  app.get(ROUTES.operatorPasskeys, guarded(operatorOnly), (request) => {
    const operator = operatorOn(request);
    return listOf(operator.account, operator.passkey);
  });

  app.post(
    passkeyRoutes.confirmOptions,
    guarded(operatorOnly, { exempt: 'the operator’s own account is not a client’s data' }),
    async (request) => {
      const operator = operatorOn(request);
      const { act, on } = parse(confirmOptionsRequestSchema, request.body);
      const options = await authenticationOptions(relying, operator.account.passkeys);
      return {
        options,
        token: challenges.mint(options.challenge, `confirm-${act}`, `${operator.id}:${on ?? ''}`),
      };
    },
  );

  app.post(
    passkeyRoutes.options,
    guarded(operatorOnly, { exempt: 'the operator’s own account is not a client’s data' }),
    async (request) => {
      const operator = operatorOn(request);
      return await registrationOptionsFor(operator, operator.account.passkeys, 'add', operator.id);
    },
  );

  app.post(
    ROUTES.operatorPasskeys,
    guarded(operatorOnly, { exempt: 'the operator’s own account is not a client’s data' }),
    async (request, reply) => {
      const operator = operatorOn(request);
      const body = parse(passkeyAddRequestSchema, request.body);
      await confirmed(operator, 'add', body.confirm);
      const challenge = challenges.open(body.token, 'add', operator.id);
      if (!challenge) throw new HttpError(400, 'Bad request');
      const passkey = await addedRegistration(request, body.response, challenge);
      const outcome = await updateAccount<'duplicate' | PasskeyListReply>(
        operator.id,
        unauthorized(),
        (account) => {
          if (account.passkeys.some((held) => held.id === passkey.id)) {
            return { account: null, result: 'duplicate' };
          }
          const next = { ...account, passkeys: [...account.passkeys, passkey] };
          return { account: next, result: listOf(next, operator.passkey) };
        },
      );
      if (outcome === 'duplicate') throw new HttpError(400, 'Bad request');
      return reply.status(201).send(outcome);
    },
  );

  app.delete<{ Params: { id: string } }>(
    `${ROUTES.operatorPasskeys}/:id`,
    guarded(operatorOnly, { exempt: 'the operator’s own account is not a client’s data' }),
    async (request, reply) => {
      const operator = operatorOn(request);
      const body = parse(passkeyRemoveRequestSchema, request.body);
      await confirmed(operator, 'remove', body.confirm);
      const outcome = await updateAccount<'none' | 'last' | PasskeyListReply>(
        operator.id,
        unauthorized(),
        (account) => {
          const held = account.passkeys.find((passkey) => passkey.id === request.params.id);
          if (!held) return { account: null, result: 'none' };
          if (account.passkeys.length === 1) return { account: null, result: 'last' };
          const next = {
            ...account,
            passkeys: account.passkeys.filter((passkey) => passkey !== held),
          };
          return { account: next, result: listOf(next, operator.passkey) };
        },
      );
      if (outcome === 'last') return reply.status(409).send({ error: 'Conflict' });
      if (outcome === 'none') throw new HttpError(404, 'Not found');
      return outcome;
    },
  );

  /** A passkey of the operator's own renamed, by the session alone: a rename lets no one in and
   * takes no way in away. A key the operator does not hold is a 404. */
  app.put<{ Params: { id: string } }>(
    passkeyRoutes.one(':id'),
    guarded(operatorOnly, { exempt: 'the operator’s own account is not a client’s data' }),
    async (request) => {
      const operator = operatorOn(request);
      const { name } = parse(passkeyRenameRequestSchema, request.body);
      const outcome = await updateAccount<'none' | PasskeyListReply>(
        operator.id,
        unauthorized(),
        (account) => {
          if (!account.passkeys.some((passkey) => passkey.id === request.params.id)) {
            return { account: null, result: 'none' };
          }
          const next = {
            ...account,
            passkeys: account.passkeys.map((passkey) =>
              passkey.id === request.params.id ? { ...passkey, name } : passkey,
            ),
          };
          return { account: next, result: listOf(next, operator.passkey) };
        },
      );
      if (outcome === 'none') throw new HttpError(404, 'Not found');
      return outcome;
    },
  );

  return { confirmed };
}
