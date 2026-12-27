import { type CustomField, listSetupDocSchema, ROUTES } from '@credo/shared';
import { type SeedCtx, Stop } from './seed-prompt';

const ROUTE = {
  customers: ROUTES.customerSetup,
  products: ROUTES.productSetup,
  orders: ROUTES.orderFields,
  deliveries: ROUTES.deliveryFields,
} as const;

/**
 * The own fields of one list or kind of document that a kind brings, added before its records: the fields the company lacks by
 * key are added after the ones it holds, and a field it holds is never changed. With `onlyWhereNone` a company that holds any
 * field of its own is left as it is, said in one line. Gives the keys the company holds
 * once this has run, which the records are sent with. A company whose list setup credo hides from it refuses the
 * save (403): the kind's own fields are then left out, and said. With `check` it says what it would add and
 * writes nothing.
 */
export async function seedFields(
  { call, read, auth, out, check }: SeedCtx,
  list: keyof typeof ROUTE,
  wanted: readonly CustomField[],
  { onlyWhereNone = false }: { onlyWhereNone?: boolean } = {},
): Promise<string[]> {
  const doc = read(
    listSetupDocSchema,
    await call('GET', ROUTE[list], auth),
    `the ${list}’ own fields`,
  );
  const held = doc.setup.customFields;
  const heldKeys = held.map((field) => field.key);
  const fresh = wanted.filter((field) => !heldKeys.includes(field.key));
  if (fresh.length === 0) return heldKeys;
  if (onlyWhereNone && held.length > 0) {
    out(`${list}: the company has its own fields; the kind's are not added`);
    return heldKeys;
  }
  if (check) {
    for (const field of fresh) out(`would set the own field ${field.label.vi} of ${list}`);
    return heldKeys;
  }
  try {
    const saved = read(
      listSetupDocSchema,
      await call('PUT', ROUTE[list], auth, {
        setup: { customFields: [...held, ...fresh] },
        version: doc.version,
      }),
      `the saved own fields of ${list}`,
    );
    for (const field of fresh) out(`${list}: added the own field ${field.label.vi}`);
    return saved.setup.customFields.map((field) => field.key);
  } catch (error) {
    if (!(error instanceof Stop && error.http === 403)) throw error;
    out(`left out: the kind's own fields of ${list} (credo does not show the company this group)`);
    return heldKeys;
  }
}
