import { nameStaffRequestSchema, STAFF_NAMES_ROUTE } from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { parse } from '../errors';
import { entryOf, guarded, right } from '../guard';
import { nameStaff } from '../records/staff-names';

/** The quick naming: many people named in one write of the list, by whoever may edit a person, as
 * today's save is for one. One entry a person named, as the save's own. */
export function registerStaffNames(app: FastifyInstance) {
  app.put(
    STAFF_NAMES_ROUTE,
    guarded(right('staff.canEdit'), { audit: 'employee.save' }),
    async (request) => {
      const entry = entryOf(request);
      const body = parse(nameStaffRequestSchema, request.body);
      const { named, skipped, changes } = await nameStaff(request, body);
      entry.many(changes);
      return { named, skipped };
    },
  );
}
