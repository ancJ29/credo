import {
  firstSetupQuietRequestSchema,
  firstSetupQuietRoute,
  type FirstSetupReply,
  firstSetupRequestSchema,
  ROUTES,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import type { Change } from '../audit';
import { forbidden, parse } from '../errors';
import { entryOf, guarded, rootOnly, whoOf } from '../guard';
import { pressFirstSetup, putOff } from '../records/first-setup';
import { groupIsShown } from '../records/settings-shown';

/** The first setup of a new company, the owner's alone (a root with a person, a company that holds the
 * part: any other is a 403). The press makes the departments and the people in three writes and answers
 * what was made, the first time and every time after; its log has one line for the setup and one for
 * each person, so that each person's own history says how they came. Putting a word off (the question, or a reminder) writes no
 * line: it changes only what the app asks. */
export function registerFirstSetupRoutes(app: FastifyInstance) {
  app.post(
    ROUTES.firstSetup,
    guarded(rootOnly, { audit: 'staff.setup', target: 'setup' }),
    async (request): Promise<FirstSetupReply> => {
      const who = whoOf(request);
      const entry = entryOf(request);
      const body = parse(firstSetupRequestSchema, request.body);
      if (!who.employeeId) throw forbidden();
      // The staff setup is the Staff group's: refused while credo does not show the company that group.
      if (!(await groupIsShown(request.storage, 'staff'))) throw forbidden();
      // Each write's lines stand on the entry once it has landed, so a press cut later has still said them.
      const lines: Change[] = [];
      const made = await pressFirstSetup(
        { storage: request.storage, log: request.log },
        who.employeeId,
        body.plan,
        (more) => {
          lines.push(...more);
          entry.many(lines);
        },
      );
      if (lines.length === 0) request.audit = [];
      return { made };
    },
  );

  app.post(
    firstSetupQuietRoute,
    guarded(rootOnly, { exempt: 'putting a word off changes only what the app asks' }),
    async (request, reply) => {
      if (!whoOf(request).employeeId) throw forbidden();
      const { quiet } = parse(firstSetupQuietRequestSchema, request.body);
      await putOff(request.storage, quiet);
      return reply.status(204).send();
    },
  );
}
