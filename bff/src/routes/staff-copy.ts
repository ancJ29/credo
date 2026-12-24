import { personalSentTo, priceSightOf } from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { whoOf } from '../guard';
import { copyNow, toldVersion } from '../records/copies';
import { registerCopy } from './copies';

/**
 * The staff copy: the setup and every person in one answer, or "no change" when the version the browser
 * holds is the one the records stand at now, which is worked out from the tags of the list and the
 * sign-ins and from the settings record (a staff member's own check has read it already). Every person of
 * the company is sent the same people; who may not see personal items is sent them without (taken off on
 * the way out), under a version that says so. What else each person may see of another is the app's to
 * draw. `build` is the BFF's, which a new build moves the version by: a copy kept under an older build is
 * sent again.
 */
export function registerStaffCopy(app: FastifyInstance, { build }: { build: string }) {
  registerCopy(app, 'staff', async (request) => {
    const who = whoOf(request);
    const now = await copyNow(request.storage, 'staff', build, who.setup);
    const { version } = toldVersion(now.version, {
      personal: true,
      sight: priceSightOf(who),
      sent: true,
      personalSent: personalSentTo(who),
    });
    return { ...now, version };
  });
}
