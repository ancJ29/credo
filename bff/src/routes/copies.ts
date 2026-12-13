import {
  COPIES_CHECK_ROUTE,
  copiesCheckRequestSchema,
  type CopyKind,
  copyQuerySchema,
  copyRoute,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { exempt } from '../audit';
import { parse } from '../errors';
import { movedOf } from '../records/copies';
import type { Deps } from './request';

type Who = Awaited<ReturnType<Deps['signedIn']>>;

/** What a copy route asks of the app: who is signed in, in the company the call names. */
export type CopyDeps = Pick<Deps, 'forClient' | 'signedIn'>;

/**
 * One copy route, as every kind has it: the call is signed in, a version that is no version is a
 * 400, and a version the browser holds that is the one the records stand at now is answered "no
 * change" without the data being read. No right is asked: a list is the same for everybody of its
 * company, and the app draws what each person may see. `answer` works out the version first, from the
 * store's tags, and hands back what reads the data once it is wanted. A read the device makes because
 * its check said the copy moved says so in its query, and does not lengthen the session.
 */
export function registerCopy<Data>(
  app: FastifyInstance,
  deps: CopyDeps,
  kind: CopyKind,
  answer: (
    request: FastifyRequest,
    who: Who,
  ) => Promise<{ version: string; data: () => Promise<Data> }>,
) {
  const { forClient, signedIn } = deps;
  app.get(copyRoute(kind), forClient, async (request) => {
    // Parsed before the session is read: it says how the session is read.
    const { version: held, renew } = parse(copyQuerySchema, request.query);
    const who = await signedIn(request, { renew: renew === undefined });
    const now = await answer(request, who);
    if (held === now.version) return { changed: false, version: now.version };
    return { changed: true, version: now.version, data: await now.data() };
  });
}

/**
 * A device's one check each minute: the copies it holds with their versions, answered with those that
 * moved, which it then reads. It costs the sign-in's own reads and one call for every tag, however
 * many copies are held. No person makes it, so it never lengthens the session: a page left open ends at
 * the session's time. No right is asked: the answer says only which of the caller's own versions still
 * stand, and a staff copy whose reader lost the right has moved, so the read of it refuses them.
 */
export function registerCopiesCheck(app: FastifyInstance, deps: CopyDeps & { build: string }) {
  app.post(
    COPIES_CHECK_ROUTE,
    exempt('a check compares versions and changes no client’s data', deps.forClient),
    async (request) => {
      const who = await deps.signedIn(request, { renew: false });
      const { held } = parse(copiesCheckRequestSchema, request.body);
      return { moved: await movedOf(request.storage, held, who, deps.build) };
    },
  );
}
