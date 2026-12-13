import {
  copyRoute,
  type CustomersCopy,
  customersCopySchema,
  normaliseEmployeeCode,
  ROUTES,
  savedCustomerSchema,
} from '@credo/shared';
import { DEMO_CUSTOMERS } from '@credo/shared/demo';
import { type SeedCtx, Stop } from './seed-prompt';

/**
 * The customers area of `pnpm seed`: adds the demo's six customers (`KH-001` to `KH-006`: code,
 * name and `extra` as the demo holds them) to the company the run is signed in to, one at a time,
 * as a clerk adds one. A customer is held by its code alone, read in capitals as the app does; a
 * 409 on an add (the code is taken) counts as held too. Nothing is changed or removed and a second
 * run adds nothing. With `check` it reads and says what it would add (`would add ...`) and writes
 * nothing.
 */
export async function seedCustomers({
  call,
  read,
  auth,
  out,
  check,
  tally,
}: SeedCtx): Promise<void> {
  // asked with no version held, the copy is answered whole
  const { data } = read(
    customersCopySchema,
    await call('GET', copyRoute('customers'), auth),
    'the customer list',
  ) as Extract<CustomersCopy, { changed: true }>;
  const codes = new Set(data.records.map(({ record }) => normaliseEmployeeCode(record.code)));
  let added = 0;
  let held = 0;
  if (!check) tally.customers = 0;
  for (const customer of DEMO_CUSTOMERS) {
    if (codes.has(normaliseEmployeeCode(customer.code))) {
      held += 1;
      continue;
    }
    if (check) {
      added += 1;
      out(`would add ${customer.code} ${customer.name}`);
      continue;
    }
    try {
      read(
        savedCustomerSchema,
        await call('POST', ROUTES.customers, auth, {
          code: customer.code,
          name: customer.name,
          extra: customer.extra,
        }),
        `the add of ${customer.code}`,
      );
    } catch (error) {
      if (!(error instanceof Stop && error.http === 409)) throw error;
      out(`${customer.code} is already there (its code is taken); left as it is`);
      held += 1;
      continue;
    }
    added += 1;
    tally.customers = added;
    out(`added ${customer.code} ${customer.name}`);
  }
  out(
    added === 0
      ? `nothing to add: all ${held} customers are there`
      : `customers: ${added} ${check ? 'would be added' : 'added'}, ${held} already there`,
  );
}
