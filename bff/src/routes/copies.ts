import { type CopyKind, copyQuerySchema, copyRoute } from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { parse } from '../errors';
import type { Deps } from './request';

type Who = Awaited<ReturnType<Deps['signedIn']>>;

/** What a copy route asks of the app: who is signed in, in the company the call names. */
export type CopyDeps = Pick<Deps, 'forClient' | 'signedIn'>;

/**
 * One copy route, as every kind has it: the call is signed in, a version that is no version is a
 * 400, and a version the browser holds that is the one the records stand at now is answered "no
 * change" without the data being read. No right is asked: a list is the same for everybody of its
 * company, and the app draws what each person may see. `answer` works out the version first, from the
 * store's tags, and hands back what reads the data once it is wanted.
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
    const who = await signedIn(request);
    const { version: held } = parse(copyQuerySchema, request.query);
    const now = await answer(request, who);
    if (held === now.version) return { changed: false, version: now.version };
    return { changed: true, version: now.version, data: await now.data() };
  });
}
