import {
  type ActivityClient,
  ActivityError,
  employeeRoutes,
  HISTORY_PAGE,
  type PersonHistoryReply,
  personLineOf,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { HttpError, parse } from '../errors';
import { readEmployee, readSetup } from '../records/staff-records';
import { idOf, type Deps } from './staff';

/** The cursor a page asks the next one by: the log's own, which is URL-safe text. */
const historyQuerySchema = z.strictObject({
  after: z
    .string()
    .regex(/^[\w-]{1,512}$/)
    .optional(),
});

/**
 * What was done to a person, newest first: one page of the log's entries about them, each turned to
 * a line by `personLineOf`, which drops what the viewer's page does not show. Whoever may see the
 * staff may read it, the root among them. The log is read under the key, once a call; no log
 * configured, or one that does not answer, is a 503, and a cursor the log refuses is a 400.
 */
export function registerPersonHistory(
  app: FastifyInstance,
  deps: Pick<Deps, 'forClient' | 'signedIn' | 'mustCan'> & { activity: ActivityClient | null },
) {
  const { forClient, signedIn, mustCan, activity } = deps;
  app.get(
    employeeRoutes.history(':id'),
    forClient,
    async (request): Promise<PersonHistoryReply> => {
      const who = await signedIn(request);
      mustCan(who, 'staff.canView');
      const id = idOf(request);
      const { after } = parse(historyQuerySchema, request.query);
      if (!(await readEmployee(request.storage, request.tenantId, id))) {
        throw new HttpError(404, 'Not found');
      }
      const { setup } = who.setup ?? (await readSetup(request.storage, request.tenantId));
      if (!activity) throw new HttpError(503, 'Service unavailable');
      const page = await activity
        .readTarget(request.tenantId, id, { after, limit: HISTORY_PAGE })
        .catch((error: unknown) => {
          if (error instanceof ActivityError && error.status === 400) {
            throw new HttpError(400, 'Bad request', {
              details: 'after: not a page of this history',
            });
          }
          request.log.warn({ err: error }, 'the audit service did not give a person’s history');
          throw new HttpError(503, 'Service unavailable');
        });
      const lines = page.entries.flatMap((entry) => {
        const line = personLineOf(entry, {
          setup,
          root: who.root,
          sees: who.permissions['staff.canSeePersonal'],
        });
        return line === null ? [] : [line];
      });
      return { lines, next: page.next };
    },
  );
}
