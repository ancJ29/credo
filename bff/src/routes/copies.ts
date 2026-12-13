import {
  COPIES_ROUTE,
  type CopiesReply,
  copiesRequestSchema,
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
 * store's tags, and hands back what reads the data once it is wanted.
 */
export function registerCopy<Data>(
  app: FastifyInstance,
  deps: CopyDeps,
  name: CopyName,
  answer: (request: FastifyRequest) => Promise<{ version: string; data: () => Promise<Data> }>,
) {
  const { forClient, signedIn } = deps;
  app.get(copyRoute(name), forClient, async (request) => {
    await signedIn(request);
    const { version: held } = parse(copyQuerySchema, request.query);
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
 * The copies a device wants, in one call: each named with the version it holds, and answered with those
 * that moved, whole, and with who is asking, which the sign-in's own reads have worked out. A page that
 * opens asks for what it draws, and the app each minute for all it holds: no person makes that one, so it
 * says that the session is not to be made longer, and a page left open ends at the session's time.
 * It costs the sign-in's reads, one call for every tag, and a read of each list that moved and is not held
 * here. A list that cannot be read is named in the answer and in the log, and the others are sent. No right
 * is asked, as on {@link registerCopy}.
 */
export function registerCopies(app: FastifyInstance, deps: CopyDeps & { build: string }) {
  app.post(
    COPIES_ROUTE,
    exempt('a read of the copies a device keeps changes no client’s data', deps.forClient),
    async (request): Promise<CopiesReply> => {
      // Of a body nobody has signed in for yet, only whether it names `renew` is looked at, which says how
      // the session is read: only a body without it is a person's read. What it holds is checked after.
      const { renew } = (request.body ?? {}) as { renew?: unknown };
      const who = await deps.signedIn(request, { renew: renew === undefined });
      const { held } = parse(copiesRequestSchema, request.body);
      const { faults, ...found } = await movedOf(request.storage, held, deps.build);
      for (const [copy, error] of faults) {
        request.log.error({ err: error, copy }, 'a copy could not be read');
      }
      return { ...found, failed: [...faults.keys()], user: userViewOf(who) };
    },
  );
}
