import { type CopyKind, copyQuerySchema, copyRoute, type PermissionId } from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { parse } from '../errors';
import type { Deps } from './request';

type Who = Awaited<ReturnType<Deps['signedIn']>>;

/** What a copy route asks of the app: who is signed in and the check that any one of its rights opens. */
export type CopyDeps = Pick<Deps, 'forClient' | 'signedIn'> & {
  mustCanAny: (who: Who, ids: readonly PermissionId[]) => void;
};

/**
 * One copy route, as every kind has it: the call is signed in, the permission is checked before
 * anything is read (any one of the rights given opens it), a version that is no tag is a 400, and a version the browser holds that is the
 * one the records stand at now is answered "no change" without the data being read. `answer` works
 * out the version first, from the lists' tags, and hands back what reads the data once it is wanted.
 */
export function registerCopy<Data>(
  app: FastifyInstance,
  deps: CopyDeps,
  kind: CopyKind,
  permissions: readonly PermissionId[],
  answer: (
    request: FastifyRequest,
    who: Who,
  ) => Promise<{ version: string; data: () => Promise<Data> }>,
) {
  const { forClient, signedIn, mustCanAny } = deps;
  app.get(copyRoute(kind), forClient, async (request) => {
    const who = await signedIn(request);
    mustCanAny(who, permissions);
    const { version: held } = parse(copyQuerySchema, request.query);
    const now = await answer(request, who);
    if (held === now.version) return { changed: false, version: now.version };
    return { changed: true, version: now.version, data: await now.data() };
  });
}
