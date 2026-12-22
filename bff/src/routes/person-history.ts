import {
  type ActivityClient,
  ActivityError,
  employeeRoutes,
  HISTORY_PAGE,
  OWN_ACTS,
  ownLineOf,
  personActorId,
  REF_SEES,
  personLineOf,
  type ReadEntry,
  type OwnActsReply,
  type Ref,
  ROUTES,
  type StaffSetup,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { personOf } from '../audit';
import { HttpError, parse } from '../errors';
import { anyPerson, guarded, right, whoOf } from '../guard';
import { readEmployee } from '../records/staff-list';
import { readSetup } from '../records/staff-records';
import { idOf } from './request';

/** The most pages of the log one history page reads past entries that give no line. */
const MAX_PAGES_READ = 5;

type Viewer = {
  setup: StaffSetup;
  root: boolean;
  sees: boolean;
  opens: (kind: Ref['kind']) => boolean;
};

/** The cursor a page asks the next one by: the log's own, which is URL-safe text. */
const historyQuerySchema = z.strictObject({
  after: z
    .string()
    .regex(/^[\w-]{1,512}$/)
    .optional(),
});

/**
 * The two reads of a person's history, one body: whoever may see the staff may read them, the root
 * among them, in the order the caller, the right, the id and `after`, the person and the setup, then
 * one keyed read of the log, under the key. No log configured, or one that does not answer, is a
 * 503, and a cursor the log refuses is a 400.
 */
function readOf<Line>(
  activity: ActivityClient | null,
  feed: 'readTarget' | 'readActor',
  lineOf: (entry: ReadEntry, viewer: Viewer & { self: string }) => Line | null,
) {
  return async (
    request: FastifyRequest,
  ): Promise<{ lines: Line[]; next: string | null; reached?: string }> => {
    const who = whoOf(request);
    const id = idOf(request);
    const { after } = parse(historyQuerySchema, request.query);
    if (!(await readEmployee(request.storage, id))) {
      throw new HttpError(404, 'Not found');
    }
    const { setup } = who.setup ?? (await readSetup(request.storage));
    if (!activity) throw new HttpError(503, 'Service unavailable');
    const readPage = (cursor: string | undefined) =>
      activity[feed](request.tenantId, feed === 'readActor' ? personActorId(id) : id, {
        after: cursor,
        limit: HISTORY_PAGE,
      }).catch((error: unknown) => {
        if (error instanceof ActivityError && error.status === 400) {
          throw new HttpError(400, 'Bad request', { details: 'after: not a page of this history' });
        }
        request.log.warn({ err: error }, 'the audit service did not give a person’s history');
        throw new HttpError(503, 'Service unavailable');
      });
    const viewer = {
      setup,
      root: who.root,
      sees: who.permissions['staff.canSeePersonal'],
      // Each record's pages open to whoever sees that record: a driver's day is a delivery request's.
      opens: (kind: Ref['kind']) => who.root || who.permissions[REF_SEES[kind]] === true,
      self: id,
    };
    return readLines(readPage, after, 1, (entry) => lineOf(entry, viewer));
  };
}

/**
 * Pages of the log read until `want` lines are held or the log ends. A page of the log can hold no
 * line the viewer's page shows (a driver's day closings are acts on them but not person acts): read
 * on, a few pages at most, so a page holds lines or is the last.
 */
async function readLines<Line>(
  readPage: (cursor: string | undefined) => Promise<{ entries: ReadEntry[]; next: string | null }>,
  after: string | undefined,
  want: number,
  lineOf: (entry: ReadEntry) => Line | null,
): Promise<{ lines: Line[]; next: string | null; reached?: string }> {
  const lines: Line[] = [];
  // The oldest entry read, line or none: the log answers newest first, so it is the last of the last page.
  let reached: string | undefined;
  let next: string | null | undefined = after;
  for (let read = 0; read < MAX_PAGES_READ; read += 1) {
    const page = await readPage(next ?? undefined);
    for (const entry of page.entries) {
      const line = lineOf(entry);
      if (line !== null) lines.push(line);
    }
    reached = page.entries.at(-1)?.createdAt ?? reached;
    next = page.next;
    if (lines.length >= want || next === null) break;
  }
  return { lines, next: next ?? null, ...(reached === undefined ? {} : { reached }) };
}

/**
 * What was done to a person, newest first, each entry turned to a line by `personLineOf`; and what
 * the person did, each turned by `ownLineOf`. Both drop what the viewer's page does not show.
 */
export function registerPersonHistory(
  app: FastifyInstance,
  { activity }: { activity: ActivityClient | null },
) {
  app.get(
    employeeRoutes.history(':id'),
    guarded(right('staff.canView')),
    readOf(activity, 'readTarget', personLineOf),
  );
  app.get(
    employeeRoutes.historyBy(':id'),
    guarded(right('staff.canView')),
    readOf(activity, 'readActor', ownLineOf),
  );
  // The session's own acts: the actor is the signed-in person, never an id from the address, and a
  // line names a record's code wherever the person made the act (the page decides each link).
  app.get(
    ROUTES.ownActs,
    guarded(anyPerson('each person reads the acts they did themselves')),
    async (request): Promise<OwnActsReply> => {
      const who = whoOf(request);
      const { setup } = who.setup ?? (await readSetup(request.storage));
      if (!activity) throw new HttpError(503, 'Service unavailable');
      const viewer = {
        setup,
        root: who.root,
        sees: who.permissions['staff.canSeePersonal'],
        opens: () => true,
        self: who.employeeId ?? '',
        own: true,
      };
      const read = await readLines(
        (cursor) =>
          activity
            .readActor(request.tenantId, personOf(who).actorId, {
              after: cursor,
              limit: HISTORY_PAGE,
            })
            .catch((error: unknown) => {
              request.log.warn(
                { err: error },
                'the audit service did not give a person’s own acts',
              );
              throw new HttpError(503, 'Service unavailable');
            }),
        undefined,
        OWN_ACTS,
        (entry) => ownLineOf(entry, viewer),
      );
      return { lines: read.lines.slice(0, OWN_ACTS) };
    },
  );
}
