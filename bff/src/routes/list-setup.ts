import { ROUTES, saveListSetupRequestSchema } from '@credo/shared';
import type { FastifyInstance } from 'fastify';
import { HttpError, parse } from '../errors';
import { copyNow } from '../records/copies';
import { registerCopy } from './copies';
import { entryOf, guarded, rootOnly } from '../guard';
import { readListSetup, saveListSetup } from '../records/list-setup';
import { groupIsShown } from '../records/settings-shown';

/** The customers' own fields: read, and saved. The root's alone, as the staff setup is: a read needs
 * no more than the root, and a save is refused while credo does not show the company the Customers
 * group. Everybody else gets the definitions in the copy `list-fields`. */
export function registerListSetupRoutes(app: FastifyInstance, { build }: { build: string }) {
  // The copy alone, for a reader that is not the app; the app's own is the minute's call.
  registerCopy(app, 'list-fields', (request) => copyNow(request.storage, 'list-fields', build));

  app.get(ROUTES.customerSetup, guarded(rootOnly), async (request) => {
    return await readListSetup(request.storage, 'customers');
  });

  app.put(
    ROUTES.customerSetup,
    guarded(rootOnly, { audit: 'customer.setup', target: 'setup' }),
    async (request) => {
      const entry = entryOf(request);
      if (!(await groupIsShown(request.storage, 'customers')))
        throw new HttpError(403, 'Forbidden');
      const body = parse(saveListSetupRequestSchema, request.body);
      const { before, after, served } = await saveListSetup(request.storage, 'customers', body);
      entry.saved(before, after);
      return served;
    },
  );
}
