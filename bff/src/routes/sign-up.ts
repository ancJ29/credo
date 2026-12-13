import {
  type CStorageClient,
  clientCodeSchema,
  clientLinkPath,
  codeCandidates,
  codeFromName,
  normalisePhone,
  recordKeys,
  SIGN_UP_KEY_DAYS,
  signUpReplySchema,
  signUpRequestSchema,
  SIGN_UPS_WAITING_MAX,
  signUpRoutes,
  storedSignUpSchema,
  phoneOfName,
  type SignUpApprovedReply,
  type SignUpListReply,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { declare, exempt, operatorOf } from '../audit';
import { hashPassword } from '../calling/password';
import { HttpError, parse } from '../errors';
import { createClientFromSignUp } from '../records/clients';
import { recordTools } from '../records/records';
import { addSignUp, codeIsHeld, countSignUps } from '../records/sign-ups';
import { SIGN_UP_LOG_MESSAGE } from '../sign-up-log';

type Deps = {
  storage: CStorageClient;
  now: () => number;
  /** The signed-in operator a call names, a 401 where it names none: an operator's session, never a
   * company's. */
  operatorSignedIn: (request: FastifyRequest) => Promise<{ id: string; name: string }>;
};

const DAY_MS = 86_400_000;

/** The owner's sign-in name a request's phone makes, kept only where it is a real phone: an older
 * request may hold a number that is not, and then the owner signs in by "root" alone. */
const ownerPhoneOf = (contactPhone: string): { ownerPhone?: string } => {
  const ownerPhone = phoneOfName(contactPhone);
  return ownerPhone === null ? {} : { ownerPhone };
};

/** The code a request waits under, read off its key. */
const codeOf = (key: string) => key.slice(recordKeys.signUpPrefix.length);

/**
 * A company asks to start, with no session and no company: the one route anyone can call that
 * writes a record, so its limits are the whole of its defence. In this order, each before the next
 * costs anything: the body under its schema (the name, a real phone, the password by the app's rule,
 * the hash of the owner's key, and an address only where she chose one), the same request pressed again answered with its own address, the queue counted (at most
 * `SIGN_UPS_WAITING_MAX` wait, else 503, writing nothing), then the addresses tried in turn (hers
 * alone; or the name's, then `-2` to `-9`): one already held is passed over (a chosen one is a 409),
 * one that waits under this very hash is the same request pressed again and answers its address,
 * and the password is hashed once, only when a free address is found. The request holds the hashes
 * alone, and the answer names the code and nothing else. It makes no company: no index line,
 * settings or root.
 */
export function registerSignUpRoutes(
  app: FastifyInstance,
  { storage, now, operatorSignedIn }: Deps,
) {
  app.post(
    signUpRoutes.send,
    exempt('a sign-up makes no company and writes no client’s data: it is one waiting request'),
    async (request, reply) => {
      const body = parse(signUpRequestSchema, request.body);
      // The address she chose, or the one her name makes; a name with no Latin letter makes none.
      const proposal = body.code ?? codeFromName(body.name);
      if (proposal === null) throw new HttpError(400, 'Bad request');
      // Her own address is tried alone; one made from the name is tried at `-2` to `-9` after it.
      const tried = body.code === undefined ? codeCandidates(proposal) : [proposal];
      const sentBefore = async (code: string) => {
        const held = await storage.getRecord(recordKeys.signUp(code));
        const read = held ? storedSignUpSchema.safeParse(held.data) : null;
        return read?.success === true && read.data.keyHash === body.keyHash;
      };
      // The same boxes pressed twice send the same hash: that is one request, and it keeps its address. It is answered with its own address before the queue is counted:
      // the twentieth to wait is not told it is full.
      for (const code of tried) {
        if (await sentBefore(code))
          return reply.status(201).send(signUpReplySchema.parse({ code }));
      }
      if ((await countSignUps(storage)) >= SIGN_UPS_WAITING_MAX) {
        throw new HttpError(503, 'Please try again later');
      }
      let passwordHash: string | undefined;
      for (const code of tried) {
        if (await codeIsHeld(storage, code)) continue;
        passwordHash ??= await hashPassword(body.password);
        const sent = await addSignUp(storage, code, {
          name: body.name,
          contactName: body.contactName,
          contactPhone: normalisePhone(body.contactPhone),
          passwordHash,
          keyHash: body.keyHash,
          sentAt: now(),
        });
        if (sent === 'taken') {
          // A rival got there first: the very same request sent at once is not a second one.
          if (await sentBefore(code)) {
            return reply.status(201).send(signUpReplySchema.parse({ code }));
          }
          continue;
        }
        // The one line the stack's alarm counts: fixed words and nothing of the request.
        request.log.info(SIGN_UP_LOG_MESSAGE);
        return reply.status(201).send(signUpReplySchema.parse({ code }));
      }
      throw new HttpError(409, 'That code is taken');
    },
  );

  /** The waiting requests, oldest first, for the operator: each with its code and no hash. */
  app.get(
    signUpRoutes.list,
    exempt('a list changes no client’s data'),
    async (request): Promise<SignUpListReply> => {
      await operatorSignedIn(request);
      const all = await recordTools(storage).every(
        recordKeys.signUpPrefix,
        storedSignUpSchema,
        'sign-up',
      );
      return {
        signUps: all
          .map(({ key, record }) => ({
            code: codeOf(key),
            name: record.name,
            ...(record.contactName === undefined ? {} : { contactName: record.contactName }),
            contactPhone: record.contactPhone,
            sentAt: record.sentAt,
          }))
          .sort((a, b) => a.sentAt - b.sentAt || a.code.localeCompare(b.code)),
      };
    },
  );

  /**
   * An approval makes the company as the operator's add does, but with the root's password hash the
   * request carries, unchanged, so no password is minted or answered; then the request goes. A code
   * made meanwhile is a 409 and the request stays for a refusal. The entry is the add's, "client
   * made", naming the new company and no password. A request that fails to go after the company is
   * made is a harmless leftover: its code is the company's now, so no one can ask it again.
   */
  app.post<{ Params: { code: string } }>(
    signUpRoutes.approve(':code'),
    { config: { audit: 'client.create' } },
    async (request, reply): Promise<SignUpApprovedReply> => {
      const operator = await operatorSignedIn(request);
      const code = clientCodeSchema.safeParse(request.params.code);
      if (!code.success) throw new HttpError(400, 'Bad request');
      const key = recordKeys.signUp(code.data);
      const waiting = await storage.getRecord(key);
      if (!waiting) throw new HttpError(404, 'Not found');
      const asked = storedSignUpSchema.parse(waiting.data);
      // A request that holds no name (an older one) makes no owner: refused here, nothing written, and
      // the request stays for the operator's refusal.
      if (asked.contactName === undefined) throw new HttpError(400, 'Bad request');
      const owner = ownerPhoneOf(asked.contactPhone);
      const made = await createClientFromSignUp(
        storage,
        {
          code: code.data,
          name: asked.name,
          madeAt: now(),
          ...owner,
          owner: {
            name: asked.contactName,
            ...(owner.ownerPhone === undefined ? {} : { phone: owner.ownerPhone }),
          },
          // A request that holds a key hands it on: it trades once for the owner's sign-in.
          ...(asked.keyHash === undefined
            ? {}
            : { signUpKey: { hash: asked.keyHash, expiresAt: now() + SIGN_UP_KEY_DAYS * DAY_MS } }),
        },
        asked.passwordHash,
      );
      if (made === 'taken') throw new HttpError(409, 'That code is taken');
      declare(request, operatorOf(operator), made.id, made.id).saved(null, {
        code: code.data,
        name: asked.name,
      });
      await storage.removeRecord(key, waiting.tag);
      return reply.status(200).send({ link: clientLinkPath(code.data) });
    },
  );

  /** A refusal removes the request and frees its address: nothing of a company was ever written. */
  app.delete<{ Params: { code: string } }>(
    signUpRoutes.one(':code'),
    exempt('a refused request names no client: it is one waiting request, and no company'),
    async (request, reply) => {
      await operatorSignedIn(request);
      const code = clientCodeSchema.safeParse(request.params.code);
      if (!code.success) throw new HttpError(400, 'Bad request');
      const key = recordKeys.signUp(code.data);
      const waiting = await storage.getRecord(key);
      if (!waiting) throw new HttpError(404, 'Not found');
      await storage.removeRecord(key, waiting.tag);
      return reply.status(204).send();
    },
  );
}
