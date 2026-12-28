import {
  CStorageError,
  type RootPasswordReply,
  rootPasswordRoute,
  setRootPasswordRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { declare, operatorOf } from '../audit';
import { guarded, operatorOn, operatorOnly } from '../guard';
import { clientOfCode } from '../records/clients';
import { parse } from '../errors';
import { hashPassword, madePassword } from '../calling/password';
import { readOwnerPhone } from '../records/owner-phone';
import type { OperatorDeps } from './client-setting';
import { setRootPassword } from '../records/staff-records';
import type { Confirmed } from './operator-auth';

type Deps = OperatorDeps & {
  now: () => number;
  confirmed: Confirmed;
};

/**
 * An operator sets a client's root password anew, with a fresh touch of their own passkey. In
 * order: the operator's session (401), the code (400 if malformed, 404 if unknown, before anything
 * of the client is read), the body (400), the touch (403), then the root's sign-in record alone,
 * through the one write piece 2's person route also uses. Every session of the root ends by its
 * new generation. The answer holds the password the app made, or none, and the
 * owner's sign-in phone where the company holds one.
 */
export function registerRootPasswordRoutes(
  app: FastifyInstance,
  { storage, storeOfLine, now, confirmed }: Deps,
) {
  app.post<{ Params: { code: string } }>(
    rootPasswordRoute(':code'),
    guarded(operatorOnly, { audit: 'client.rootPassword' }),
    async (request): Promise<RootPasswordReply> => {
      const operator = operatorOn(request);
      const { id, held } = await clientOfCode(
        { storage, storeOfLine },
        request,
        request.params.code,
      );
      const entry = declare(request, operatorOf(operator), id, id);
      const body = parse(setRootPasswordRequestSchema, request.body);
      await confirmed(operator, 'root-password', body.confirm, request.params.code);
      // Read before anything is written: the page tells the owner what to sign in with. It is for that message
      // alone, so a record that does not parse is taken as none; a store that cannot answer still fails the call.
      const ownerPhone = await readOwnerPhone(held).catch((error: unknown) => {
        if (error instanceof CStorageError) throw error;
        request.log.warn({ client: id }, 'the owner’s phone record does not parse');
        return null;
      });
      const password = body.password ?? madePassword();
      const set = await setRootPassword(held, await hashPassword(password), now);
      // A client without its root's record is a fault of the store, not a caller's to settle.
      if (set === 'not owned') throw new Error('a client’s root sign-in record is missing');
      entry.saved(null, null);
      return {
        made: body.password === null ? password : null,
        ...(ownerPhone === null ? {} : { ownerPhone }),
      };
    },
  );
}
