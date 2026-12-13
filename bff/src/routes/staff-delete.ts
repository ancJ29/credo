import {
  archiveEmployeeRequestSchema,
  RECORD_DELETED,
  employeeRoutes,
  isDeleted,
  normaliseSignInName,
} from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { declare, personOf } from '../audit';
import { conflict, HttpError, parse } from '../errors';
import { deleteEmployee, endSessions, readEmployee } from '../records/staff-records';
import { type Deps, idOf, mustNotBeOwner, newest, paramsOf, viewerOf } from './staff';

/** A person deleted, the root's alone: the body is read first, then the one write over the version
 * read sets the flag off and `extra.isDeleted`, the sessions are ended as the lock ends them, and the
 * answer is 204. The record, its history, its code and its email stay; every read and act then
 * answers 404, and a second delete's 404 carries `RECORD_DELETED` where an id never there has none. */
export function registerStaffDelete(app: FastifyInstance, deps: Deps) {
  const { forClient, signedIn, mustBeRoot } = deps;

  app.post(
    employeeRoutes.delete(':id'),
    { ...forClient, config: { audit: 'employee.delete' } },
    async (request, reply) => {
      const who = await signedIn(request);
      const entry = declare(request, personOf(who), paramsOf(request).id);
      mustBeRoot(who);
      await mustNotBeOwner(request.storage, idOf(request));
      const body = parse(archiveEmployeeRequestSchema, request.body);
      const viewer = await viewerOf(request.storage, who);
      const found = await readEmployee(request.storage, request.tenantId, idOf(request));
      if (!found) throw new HttpError(404, 'Not found');
      if (isDeleted(found.employee))
        throw new HttpError(404, 'Not found', { details: RECORD_DELETED });
      const written = await deleteEmployee(
        request.storage,
        request.tenantId,
        found.employee,
        body.version,
      );
      if (written === 'moved')
        throw conflict(await newest(request.storage, found.employee.id, viewer));
      entry.saved(found.employee, written.deleted);
      await endSessions(
        request.storage,
        request.tenantId,
        normaliseSignInName(found.employee.code),
        (user) => user.employeeId === found.employee.id,
      );
      return reply.status(204).send();
    },
  );
}
