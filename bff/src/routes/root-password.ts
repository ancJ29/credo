import {
  type ConfirmAct,
  type Confirmation,
  type RootPasswordReply,
  rootPasswordRoute,
  setRootPasswordRequestSchema,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { declare, operatorOf } from '../audit';
import { guarded, operatorOn, operatorOnly } from '../guard';
import { clientOfCode, ROOT_NAME } from '../records/clients';
import { parse } from '../errors';
import { hashPassword, madePassword } from '../calling/password';
import type { OperatorDeps } from './client-setting';
import { setSignInPassword } from '../records/staff-records';

type Deps = OperatorDeps & {
  now: () => number;
  /** The fresh touch for an act, or a 403. */
  confirmed: (operator: { id: string }, act: ConfirmAct, confirm: Confirmation) => Promise<void>;
};

/**
 * An operator sets a client's root password anew, with a fresh touch of their own passkey. In
 * order: the operator's session (401), the code (400 if malformed, 404 if unknown, before anything
 * of the client is read), the body (400), the touch (403), then the root's sign-in record alone,
 * through the one write piece 2's person route also uses. Every session of the root ends by its
 * new generation. The answer holds the password the app made, or none.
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
      await confirmed(operator, 'root-password', body.confirm);
      const password = body.password ?? madePassword();
      const set = await setSignInPassword(
        held,
        ROOT_NAME,
        (user) => user.root,
        await hashPassword(password),
        now,
      );
      // A client without its root's record is a fault of the store, not a caller's to settle.
      if (set === 'not owned') throw new Error('a client’s root sign-in record is missing');
      entry.saved(null, null);
      return { made: body.password === null ? password : null };
    },
  );
}
