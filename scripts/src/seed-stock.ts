import {
  copyRoute,
  normaliseEmployeeCode,
  type ProductsCopy,
  productsCopySchema,
  productRoutes,
  stockCopySchema,
  stockReplySchema,
  thousandthsOf,
} from '@credo/shared';
import { holdsOwn, ownLine } from './seed-own';
import { type SeedCtx, Stop } from './seed-prompt';

/**
 * The stock area of `pnpm seed`: the first "Nhập hàng" of each product the kind starts with stock (the entry's `start`,
 * whole units by code), once, through the product's own route as a person at the warehouse presses it. A product holding
 * figures already (a record in the stock list) is left as it is, never counted or added to; a product whose stock the
 * company does not keep, or one the company lacks (the products area was not run), is skipped and said. A 409 (somebody
 * recorded figures since the read) counts as held. A company whose Settings keep no stock (Tồn kho off) says so and
 * records nothing, with `check` the same. A kind that starts no stock says so. Nothing is counted or removed,
 * and a second run adds nothing. With `check` it reads and says what it would record (`would record ...`) and writes
 * nothing.
 */
export async function seedStock(ctx: SeedCtx): Promise<void> {
  const { call, read, auth, out, check, tally, kind } = ctx;
  if (!ctx.stockOn) {
    out('stock: the company keeps no stock (Cài đặt › Tồn kho is off); nothing recorded');
    return;
  }
  const start = Object.entries(kind.products.start);
  if (start.length === 0) {
    out('stock: this kind starts with no stock');
    return;
  }
  // asked with no version held, the copies are answered whole
  const products = (
    read(
      productsCopySchema,
      await call('GET', copyRoute('products'), auth),
      'the product list',
    ) as Extract<ProductsCopy, { changed: true }>
  ).data.records.map(({ record }) => record);
  const figures = new Set(
    (
      read(stockCopySchema, await call('GET', copyRoute('stock'), auth), 'the stock list') as {
        data: { records: { record: { id: string } }[] };
      }
    ).data.records.map(({ record }) => record.id),
  );
  // a company with figures of a product the kind does not name keeps its own stock: none of the kind's are recorded
  const codeOf = new Map(products.map((one) => [one.id, one.code]));
  const own = holdsOwn(
    [...figures].map((id) => codeOf.get(id) ?? id),
    [...kind.products.records.map((one) => one.code), ...start.map(([code]) => code)],
  );
  let added = 0;
  let held = 0;
  let skipped = 0;
  if (!check) tally.stock = 0;
  if (own) {
    out(ownLine('stock'));
    return;
  }
  for (const [code, units] of start) {
    const product = products.find(
      (one) => normaliseEmployeeCode(one.code) === normaliseEmployeeCode(code),
    );
    // a check with the products area ahead of it: the product the company lacks is added there, then recorded here
    const coming =
      product === undefined && check && ctx.areas.includes('products')
        ? kind.products.records.find(
            (one) => normaliseEmployeeCode(one.code) === normaliseEmployeeCode(code),
          )
        : undefined;
    if (coming?.stocked === true) {
      added += 1;
      out(`would record ${units} ${coming.unit} of ${code} ${coming.name} as received`);
      continue;
    }
    if (product === undefined || !product.stocked) {
      skipped += 1;
      out(
        `${code} skipped: ${product === undefined ? 'the company does not hold it' : 'its stock is not kept'}`,
      );
      continue;
    }
    if (figures.has(product.id)) {
      held += 1;
      continue;
    }
    if (check) {
      added += 1;
      out(`would record ${units} ${product.unit} of ${code} ${product.name} as received`);
      continue;
    }
    try {
      read(
        stockReplySchema,
        await call('POST', productRoutes.received(product.id), auth, {
          received: thousandthsOf(units),
          version: '',
        }),
        `the first goods received of ${code}`,
      );
    } catch (error) {
      if (!(error instanceof Stop && error.http === 409)) throw error;
      out(`${code} already holds figures; left as they are`);
      held += 1;
      continue;
    }
    added += 1;
    tally.stock = added;
    out(`recorded ${units} ${product.unit} of ${code} ${product.name} as received`);
  }
  out(
    added === 0
      ? `nothing to record: ${held} products hold figures${skipped === 0 ? '' : `, ${skipped} skipped`}`
      : `stock: ${added} ${check ? 'would be recorded' : 'recorded'}, ${held} already there${skipped === 0 ? '' : `, ${skipped} skipped`}`,
  );
}
