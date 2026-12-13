import type { FastifyInstance } from 'fastify';
import { copyNow } from '../records/copies';
import { type CopyDeps, registerCopy } from './copies';

/**
 * The staff copy: the setup and every person in one answer, the same for everybody of the company, or
 * "no change" when the version the browser holds is the one the records stand at now, which is worked
 * out from their tags and reads no record. What each person may see of another is the app's to draw.
 * `build` is the BFF's, which a new build moves the version by: a copy kept under an older build is
 * sent again.
 */
export function registerStaffCopy(app: FastifyInstance, deps: CopyDeps & { build: string }) {
  registerCopy(app, deps, 'staff', ({ storage }) => copyNow(storage, 'staff', deps.build));
}
