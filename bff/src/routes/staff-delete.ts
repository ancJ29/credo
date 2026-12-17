import { archiveEmployeeRequestSchema, employeeRoutes } from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { parse } from '../errors';
import { entryOf, guarded, rootOnly } from '../guard';
import { mustNotBeOwner } from '../records/owner';
import { deletePerson } from '../records/staff-list';
import { idOf } from './request';
import { endSessionsOf } from './staff';

/** The staff delete: one route, beside the staff routes it leaves (`staff.ts`). */
export function registerStaffDelete(app: FastifyInstance) {
  /** A person deleted, the root's alone: their record, its history, its code and its email stay, and
   * every read and act then answers 404. A second delete's 404 carries `RECORD_DELETED`, which the app
   * reads as the end the delete wanted. */
  app.post(
    employeeRoutes.delete(':id'),
    guarded(rootOnly, { audit: 'employee.delete', target: ':id' }),
    async (request) => {
      const entry = entryOf(request);
      const id = idOf(request);
      const { version } = parse(archiveEmployeeRequestSchema, request.body);
      await mustNotBeOwner(request.storage, id);
      const { was, now: deleted, copy } = await deletePerson(request, id, version);
      entry.saved(was, deleted.record);
      await endSessionsOf(request.storage, was);
      return { copy };
    },
  );
}
