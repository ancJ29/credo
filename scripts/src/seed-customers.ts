import {
  copyRoute,
  customerRoutes,
  type CustomersCopy,
  customersCopySchema,
  normaliseEmployeeCode,
  ROUTES,
  savedCustomerSchema,
} from '@credo/shared';
import { seedFields } from './seed-fields';
import { holdsOwn, ownLine } from './seed-own';
import { type SeedCtx, Stop } from './seed-prompt';
import { refreshRecords } from './seed-refresh';

/**
 * The customers area of `pnpm seed`: first the own fields of customers the kind brings, added by key where
 * the company lacks them (`seedFields`), then the kind's customers (code, name and `extra` as the entry holds them: the
 * phone, the address with its point, the address book and the usual one of it, the note and the own fields) to the company the run is signed in to, one at a time,
 * as a clerk adds one. A customer is held by its code alone, read in capitals as the app does; a
 * 409 on an add (the code is taken) counts as held too. A customer is sent with the own fields the company has
 * (the keys its customers' fields name) beside the phone, the address with its point, the address
 * book and the note; what is left out is said in one line. Nothing is removed and a second
 * run adds nothing; a held record is changed only with `refresh` (`refreshRecords`). With `check` it reads and says what it would add (`would add ...`) and writes
 * nothing.
 */
export async function seedCustomers(ctx: SeedCtx): Promise<void> {
  const { call, read, auth, out, check, tally, kind } = ctx;
  const keys = await seedFields(ctx, 'customers', kind.customers.fields);
  // asked with no version held, the copy is answered whole
  const { data } = read(
    customersCopySchema,
    await call('GET', copyRoute('customers'), auth),
    'the customer list',
  ) as Extract<CustomersCopy, { changed: true }>;
  const kept = new Set<string>([
    'phone',
    'address',
    'mapUrl',
    'lat',
    'lng',
    'addresses',
    'usualPlace',
    'note',
    ...keys,
  ]);
  if (ctx.refresh) {
    await refreshRecords(
      ctx,
      {
        held: data.records,
        wanted: kind.customers.records,
        keys: kept,
        route: customerRoutes.one,
        rest: () => ({}),
      },
      normaliseEmployeeCode,
    );
  }
  let leftOut = false;
  const codes = new Set(data.records.map(({ record }) => normaliseEmployeeCode(record.code)));
  let added = 0;
  let held = 0;
  if (!check) tally.customers = 0;
  // a company with a customer the kind does not name keeps its own: none of the kind's are added
  const own = holdsOwn(
    data.records.map(({ record }) => record.code),
    kind.customers.records.map((customer) => customer.code),
  );
  if (own) out(ownLine('customers'));
  for (const customer of own ? [] : kind.customers.records) {
    if (codes.has(normaliseEmployeeCode(customer.code))) {
      held += 1;
      continue;
    }
    if (check) {
      added += 1;
      out(`would add ${customer.code} ${customer.name}`);
      continue;
    }
    const extra = Object.fromEntries(
      Object.entries(customer.extra).filter(([key]) => kept.has(key)),
    );
    if (Object.keys(extra).length < Object.keys(customer.extra).length) leftOut = true;
    try {
      read(
        savedCustomerSchema,
        await call('POST', ROUTES.customers, auth, {
          code: customer.code,
          name: customer.name,
          extra,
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
  if (leftOut) out("left out: the kind's own fields of customers (the company does not have them)");
  if (own) return;
  out(
    added === 0
      ? `nothing to add: all ${held} customers are there`
      : `customers: ${added} ${check ? 'would be added' : 'added'}, ${held} already there`,
  );
}
