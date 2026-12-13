import {
  COPIES_CHECK_ROUTE,
  type CopiesCheckReply,
  copiesCheckRequestSchema,
  type CopyName,
  copyQuerySchema,
  copyRoute,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { exempt } from '../audit';
import { parse } from '../errors';
import { movedOf } from '../records/copies';
import { readWhole, versionOfList, type WholeList } from '../records/whole';
import { type Deps, userViewOf } from './request';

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
  name: CopyName,
  answer: (request: FastifyRequest) => Promise<{ version: string; data: () => Promise<Data> }>,
) {
  const { forClient, signedIn } = deps;
  app.get(copyRoute(name), forClient, async (request) => {
    // Parsed before the session is read: it says how the session is read.
    const { version: held, renew } = parse(copyQuerySchema, request.query);
    await signedIn(request, { renew: renew === undefined });
    const now = await answer(request);
    if (held === now.version) return { changed: false, version: now.version };
    return { changed: true, version: now.version, data: await now.data() };
  });
}

/** The copy of a list kept whole: the list as it is stored, at its record's tag. */
export function registerListCopy<R extends { id: string }>(
  app: FastifyInstance,
  deps: CopyDeps,
  name: CopyName,
  listOf: (request: FastifyRequest) => WholeList<R>,
) {
  registerCopy(app, deps, name, async (request) => {
    const list = listOf(request);
    const version = await versionOfList(request.storage, list);
    return { version, data: async () => await readWhole(request.storage, list, version) };
  });
}

/**
 * A device's one check each minute: the copies it holds with their versions, answered with those that
 * moved, which it then reads, and with who is asking, which the sign-in's own reads have worked out:
 * the copies ask no right, so this is where a device hears that one was taken away. It costs those
 * reads and one call for every tag, however many copies are held. No person makes it, so it never lengthens the session: a page left open ends at
 * the session's time. No right is asked: the answer says only which of the caller's own versions still
 * stand, and what the caller may do.
 */
export function registerCopiesCheck(app: FastifyInstance, deps: CopyDeps & { build: string }) {
  app.post(
    COPIES_CHECK_ROUTE,
    exempt('a check compares versions and changes no client’s data', deps.forClient),
    async (request): Promise<CopiesCheckReply> => {
      const who = await deps.signedIn(request, { renew: false });
      const { held } = parse(copiesCheckRequestSchema, request.body);
      return { moved: await movedOf(request.storage, held, deps.build), user: userViewOf(who) };
    },
  );
}
