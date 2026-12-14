import type { FastifyInstance } from 'fastify';
import { whoOf } from '../guard';
import { copyNow } from '../records/copies';
import { registerCopy } from './copies';

/**
 * The staff copy: the setup and every person in one answer, the same for everybody of the company, or
 * "no change" when the version the browser holds is the one the records stand at now, which is worked
 * out from the tags of the list and the sign-ins and from the settings record (a staff member's own
 * check has read it already). What each person may see of another is the app's to draw.
 * `build` is the BFF's, which a new build moves the version by: a copy kept under an older build is
 * sent again.
 */
export function registerStaffCopy(app: FastifyInstance, { build }: { build: string }) {
  registerCopy(app, 'staff', (request) =>
    copyNow(request.storage, 'staff', build, whoOf(request).setup),
  );
}
