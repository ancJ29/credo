import {
  type ActivityClient,
  ActivityError,
  employeeRoutes,
  HISTORY_PAGE,
  ownLineOf,
  personActorId,
  personLineOf,
  type ReadEntry,
  type StaffSetup,
} from '@credo/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { HttpError, parse } from '../errors';
import { readEmployee, readSetup } from '../records/staff-records';
import { idOf, type Deps } from './staff';

type Viewer = { setup: StaffSetup; root: boolean; sees: boolean; office: boolean };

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
  deps: Pick<Deps, 'signedIn' | 'mustCan'> & { activity: ActivityClient | null },
  feed: 'readTarget' | 'readActor',
  lineOf: (entry: ReadEntry, viewer: Viewer & { self: string }) => Line | null,
) {
  const { signedIn, mustCan, activity } = deps;
  return async (request: FastifyRequest): Promise<{ lines: Line[]; next: string | null }> => {
    const who = await signedIn(request);
    mustCan(who, 'staff.canView');
    const id = idOf(request);
    const { after } = parse(historyQuerySchema, request.query);
    if (!(await readEmployee(request.storage, request.tenantId, id))) {
      throw new HttpError(404, 'Not found');
    }
    const { setup } = who.setup ?? (await readSetup(request.storage, request.tenantId));
    if (!activity) throw new HttpError(503, 'Service unavailable');
    const page = await activity[feed](
      request.tenantId,
      feed === 'readActor' ? personActorId(id) : id,
      { after, limit: HISTORY_PAGE },
    ).catch((error: unknown) => {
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
      // The record pages of orders, deliveries, customers and products open to whoever sees orders.
      office: who.root || who.permissions['orders.canView'] === true,
      self: id,
    };
    const lines = page.entries.flatMap((entry) => {
      const line = lineOf(entry, viewer);
      return line === null ? [] : [line];
    });
    return { lines, next: page.next };
  };
}

/**
 * What was done to a person, newest first, each entry turned to a line by `personLineOf`; and what
 * the person did, each turned by `ownLineOf`. Both drop what the viewer's page does not show.
 */
export function registerPersonHistory(
  app: FastifyInstance,
  deps: Pick<Deps, 'forClient' | 'signedIn' | 'mustCan'> & { activity: ActivityClient | null },
) {
  app.get(employeeRoutes.history(':id'), deps.forClient, readOf(deps, 'readTarget', personLineOf));
  app.get(employeeRoutes.historyBy(':id'), deps.forClient, readOf(deps, 'readActor', ownLineOf));
}
