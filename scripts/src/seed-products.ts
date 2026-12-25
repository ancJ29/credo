import {
  configDocSchema,
  copyRoute,
  type ProductsCopy,
  productsCopySchema,
  normaliseEmployeeCode,
  pricesOn,
  productRoutes,
  ROUTES,
  savedProductSchema,
} from '@credo/shared';
import { seedFields } from './seed-fields';
import { holdsOwn, ownLine } from './seed-own';
import { type SeedCtx, Stop } from './seed-prompt';
import { refreshRecords } from './seed-refresh';

/**
 * The products area of `pnpm seed`: first the own fields of products the kind brings, added by key where the
 * company lacks them (`seedFields`), then the kind's products (code, name, unit, price where the kind keeps
 * prices, and whether its stock is kept, as the entry holds them) to the company the run is signed in to, one at a
 * time, as a clerk adds one. A product is held by its code alone, read in capitals as the app does; a 409 on an add (the
 * code is taken) counts as held too. The entry's price is sent whatever the company chose about prices (a company that
 * does not require them takes one as well). A product is sent with the own fields the company has (the keys its
 * products' fields name) beside the note; what is left out is said in one line. A company that requires prices
 * refuses a product with none (the bff's 400): such a product is skipped with one line and the run goes on. Starting stock is the stock
 * area's (`seed-stock.ts`), not this one's. Nothing is removed and a second run adds nothing; a held record is changed only with `refresh` (`refreshRecords`). With `check` it reads and says what it would add
 * (`would add ...`) and writes nothing.
 */
export async function seedProducts(ctx: SeedCtx): Promise<void> {
  const { call, read, auth, out, check, tally, kind } = ctx;
  const keys = await seedFields(ctx, 'products', kind.products.fields);
  // asked with no version held, the copy is answered whole
  const { data } = read(
    productsCopySchema,
    await call('GET', copyRoute('products'), auth),
    'the product list',
  ) as Extract<ProductsCopy, { changed: true }>;
  const { config } = read(configDocSchema, await call('GET', ROUTES.config, auth), 'the settings');
  // a check ahead of the settings area reads the prices as the kind will set them where the company chose none
  const required = pricesOn(
    check && ctx.areas.includes('settings') && config.prices === undefined
      ? { prices: kind.settings.prices }
      : config,
  );
  const kept = new Set<string>(['note', ...keys]);
  if (ctx.refresh) {
    await refreshRecords(
      ctx,
      {
        held: data.records,
        wanted: kind.products.records,
        keys: kept,
        route: productRoutes.one,
        rest: ({ price, stocked }) => ({ stocked, ...(price === undefined ? {} : { price }) }),
      },
      normaliseEmployeeCode,
    );
  }
  let leftOut = false;
  const codes = new Set(data.records.map(({ record }) => normaliseEmployeeCode(record.code)));
  let added = 0;
  let held = 0;
  let skipped = 0;
  if (!check) tally.products = 0;
  // a company with a product the kind does not name keeps its own: none of the kind's are added
  const own = holdsOwn(
    data.records.map(({ record }) => record.code),
    kind.products.records.map((product) => product.code),
  );
  if (own) out(ownLine('products'));
  for (const product of own ? [] : kind.products.records) {
    if (codes.has(normaliseEmployeeCode(product.code))) {
      held += 1;
      continue;
    }
    if (required && product.price === undefined) {
      skipped += 1;
      out(`${product.code} skipped: it has no price and the company requires one`);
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
  if (leftOut) out("left out: the kind's own fields of products (the company does not have them)");
  if (own) return;
  const tail = skipped === 0 ? '' : `, ${skipped} skipped`;
  out(
    added === 0
      ? `nothing to add: ${skipped === 0 ? 'all ' : ''}${held} products are there${tail}`
      : `products: ${added} ${check ? 'would be added' : 'added'}, ${held} already there${tail}`,
  );
}
