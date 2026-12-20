import {
  copyRoute,
  type ProductsCopy,
  productsCopySchema,
  type ListFieldsCopy,
  listFieldsCopySchema,
  normaliseEmployeeCode,
  ROUTES,
  savedProductSchema,
} from '@credo/shared';
import { DEMO_PRODUCTS } from '@credo/shared/demo';
import { type SeedCtx, Stop } from './seed-prompt';

/**
 * The products area of `pnpm seed`: adds the demo's seven products (`DV-001`, `VT-001` to `VT-006`: code,
 * name, unit, price and whether its stock is kept, as the demo holds them) to the company the run is signed in to, one at a
 * time, as a clerk adds one. A product is held by its code alone, read in capitals as the app does; a 409 on an add (the
 * code is taken) counts as held too. The demo's price is sent whatever the company chose about prices (a company that
 * does not require them takes one as well). A product is sent with the own fields the company has (the keys its
 * products' fields name, read from the copy of the lists' fields) beside the note; what is left out is said in one
 * line. The demo gives its products no starting stock (the local demo's stock comes from its orders alone), so none is
 * added. Nothing is changed or removed and a second run adds nothing. With `check` it reads and says what it would add
 * (`would add ...`) and writes nothing.
 */
export async function seedProducts({
  call,
  read,
  auth,
  out,
  check,
  tally,
}: SeedCtx): Promise<void> {
  // asked with no version held, the copy is answered whole
  const { data } = read(
    productsCopySchema,
    await call('GET', copyRoute('products'), auth),
    'the product list',
  ) as Extract<ProductsCopy, { changed: true }>;
  const { data: own } = read(
    listFieldsCopySchema,
    await call('GET', copyRoute('list-fields'), auth),
    'the lists’ own fields',
  ) as Extract<ListFieldsCopy, { changed: true }>;
  const kept = new Set<string>(['note', ...own.products.map((field) => field.key)]);
  let leftOut = false;
  const codes = new Set(data.records.map(({ record }) => normaliseEmployeeCode(record.code)));
  let added = 0;
  let held = 0;
  if (!check) tally.products = 0;
  for (const product of DEMO_PRODUCTS) {
    if (codes.has(normaliseEmployeeCode(product.code))) {
      held += 1;
      continue;
    }
    if (check) {
      added += 1;
      out(`would add ${product.code} ${product.name}`);
      continue;
    }
    const extra = Object.fromEntries(
      Object.entries(product.extra).filter(([key]) => kept.has(key)),
    );
    if (Object.keys(extra).length < Object.keys(product.extra).length) leftOut = true;
    try {
      read(
        savedProductSchema,
        await call('POST', ROUTES.products, auth, {
          code: product.code,
          name: product.name,
          unit: product.unit,
          price: product.price,
          stocked: product.stocked,
          extra,
        }),
        `the add of ${product.code}`,
      );
    } catch (error) {
      if (!(error instanceof Stop && error.http === 409)) throw error;
      out(`${product.code} is already there (its code is taken); left as it is`);
      held += 1;
      continue;
    }
    added += 1;
    tally.products = added;
    out(`added ${product.code} ${product.name}`);
  }
  if (leftOut) out("left out: the demo's own fields of products (the company does not have them)");
  out(
    added === 0
      ? `nothing to add: all ${held} products are there`
      : `products: ${added} ${check ? 'would be added' : 'added'}, ${held} already there`,
  );
}
