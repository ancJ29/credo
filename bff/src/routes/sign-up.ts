import {
  type CStorageClient,
  clientCodeSchema,
  clientLinkPath,
  codeCandidates,
  codeFromName,
  normalisePhone,
  recordKeys,
  signUpReplySchema,
  signUpRequestSchema,
  SIGN_UPS_WAITING_MAX,
  signUpRoutes,
  storedSignUpSchema,
  phoneOfName,
  type SignUpApprovedReply,
  type SignUpListReply,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { declare, operatorOf } from '../audit';
import { guarded, open, operatorOn, operatorOnly } from '../guard';
import { HttpError, parse } from '../errors';
import { createClientFromSignUp } from '../records/clients';
import { every } from '../records/records';
import {
  addSignUp,
  codeIsHeld,
  countSignUps,
  sentBefore as wasSentBefore,
} from '../records/sign-ups';
import { SIGN_UP_LOG_MESSAGE } from '../sign-up-log';

type Deps = {
  storage: CStorageClient;
  now: () => number;
  /** The signed-in operator a call names, a 401 where it names none: an operator's session, never a
   * company's. */
};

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
 * costs anything: the body under its schema (the name, the owner's name and a real phone; no
 * address, password or key, which a body holding is a 400), the same request pressed again answered with
 * its own address, the queue counted (at most `SIGN_UPS_WAITING_MAX` wait, else 503, writing nothing),
 * then the addresses the name makes tried in turn (the proposal, then `-2` to `-9`): one already held
 * is passed over, and one that waits under this very name, owner and phone is the same request pressed again and answers
 * its address. Nothing is hashed here, no key is made, and the answer names the code and nothing else. It makes no
 * company: no index line, settings or root; the approval makes the first password.
 */
export function registerSignUpRoutes(app: FastifyInstance, { storage, now }: Deps) {
  app.post(
    signUpRoutes.send,
    guarded(open('a company signs up before it has a company, a person or a session'), {
      exempt: 'a sign-up makes no company and writes no client’s data: it is one waiting request',
    }),
    async (request, reply) => {
      const body = parse(signUpRequestSchema, request.body);
      // The address her name makes; a name with no Latin letter makes none. It is tried at `-2` to `-9` after.
      const proposal = codeFromName(body.name);
      if (proposal === null) throw new HttpError(400, 'Bad request');
      const tried = codeCandidates(proposal);
      const sent = { ...body, contactPhone: normalisePhone(body.contactPhone) };
      const sentBefore = (code: string) => wasSentBefore(storage, code, sent);
      // The same boxes pressed twice are the same name, owner and phone: that is one request, and it keeps its address. It is answered with its own address before the queue is counted:
      // the twentieth to wait is not told it is full.
      for (const code of tried) {
        if (await sentBefore(code))
          return reply.status(201).send(signUpReplySchema.parse({ code }));
      }
      if ((await countSignUps(storage)) >= SIGN_UPS_WAITING_MAX) {
        throw new HttpError(503, 'Please try again later');
      }
      for (const code of tried) {
        if (await codeIsHeld(storage, code)) {
          // A rival's very same request may have just taken it: that is this request pressed twice.
          if (await sentBefore(code))
            return reply.status(201).send(signUpReplySchema.parse({ code }));
          continue;
        }
        const sent = await addSignUp(storage, code, {
          name: body.name,
          contactName: body.contactName,
          contactPhone: normalisePhone(body.contactPhone),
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

  /** The waiting requests, oldest first, for the operator: each with its code and nothing else of the request. */
  app.get(
    signUpRoutes.list,
    guarded(operatorOnly, { exempt: 'a list changes no client’s data' }),
    async (): Promise<SignUpListReply> => {
      const all = await every(storage, recordKeys.signUpPrefix, storedSignUpSchema, 'sign-up');
      return {
        signUps: all
          .map(({ key, record }) => ({
            code: codeOf(key),
            name: record.name,
            contactName: record.contactName,
            contactPhone: record.contactPhone,
            sentAt: record.sentAt,
          }))
          .sort((a, b) => a.sentAt - b.sentAt || a.code.localeCompare(b.code)),
      };
    },
  );

  /**
   * An approval makes the company as the operator's add does, with a first password made by the app's
   * rule and answered once beside the link; then the request goes. A code made meanwhile is a 409 and
   * the request stays for a refusal. The entry is the add's, "client made", naming the new company and
   * no password. A request that fails to go after the company is
   * made is a harmless leftover: its code is the company's now, so no one can ask it again.
   */
  app.post<{ Params: { code: string } }>(
    signUpRoutes.approve(':code'),
    guarded(operatorOnly, { audit: 'client.create' }),
    async (request, reply): Promise<SignUpApprovedReply> => {
      const operator = operatorOn(request);
      const code = clientCodeSchema.safeParse(request.params.code);
      if (!code.success) throw new HttpError(400, 'Bad request');
      const key = recordKeys.signUp(code.data);
      const waiting = await storage.getRecord(key);
      if (!waiting) throw new HttpError(404, 'Not found');
      const asked = storedSignUpSchema.parse(waiting.data);
      const owner = ownerPhoneOf(asked.contactPhone);
      const made = await createClientFromSignUp(storage, {
        code: code.data,
        name: asked.name,
        madeAt: now(),
        ...owner,
        owner: {
          name: asked.contactName,
          ...(owner.ownerPhone === undefined ? {} : { phone: owner.ownerPhone }),
        },
      });
      if (made === 'taken') throw new HttpError(409, 'That code is taken');
      declare(request, operatorOf(operator), made.id, made.id).saved(null, {
        code: code.data,
        name: asked.name,
      });
      await storage.removeRecord(key, waiting.tag);
      return reply.status(200).send({ link: clientLinkPath(code.data), password: made.password });
    },
  );

  /** A refusal removes the request and frees its address: nothing of a company was ever written. */
  app.delete<{ Params: { code: string } }>(
    signUpRoutes.one(':code'),
    guarded(operatorOnly, {
      exempt: 'a refused request names no client: it is one waiting request, and no company',
    }),
    async (request, reply) => {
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
