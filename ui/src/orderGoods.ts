import {
  addDays,
  addQuantities,
  type Language,
  type Order,
  type OrderLine,
  owedDayOf,
} from '@credo/shared';
import type { TFunction } from 'i18next';
import { shownDay } from './day';
import { numberOf } from './number';

/** The products a row names before it says how many more. */
const NAMED = 2;

/** The pieces of the lines a unit, in the order the units first come: "150 cái, 20 đôi". */
export function piecesOf(
  lines: readonly Pick<OrderLine, 'unit' | 'quantity'>[],
  language: Language,
) {
  const sums = new Map<string, number>();
  for (const { unit, quantity } of lines) sums.set(unit, (sums.get(unit) ?? 0) + quantity);
  return [...sums].map(([unit, sum]) => `${numberOf(sum, language)} ${unit}`).join(', ');
}

/** The pieces there are of the pieces ordered, a unit each: "92/100 cái". */
export function piecesThere(
  lines: readonly Pick<OrderLine, 'unit' | 'quantity'>[],
  short: readonly Pick<OrderLine, 'unit' | 'quantity'>[],
  language: Language,
) {
  const sums = new Map<string, { all: number; missing: number }>();
  for (const { unit, quantity } of lines) {
    const sum = sums.get(unit) ?? { all: 0, missing: 0 };
    sums.set(unit, { ...sum, all: addQuantities(sum.all, quantity) });
  }
  for (const { unit, quantity } of short) {
    const sum = sums.get(unit)!;
    sums.set(unit, { ...sum, missing: addQuantities(sum.missing, quantity) });
  }
  return [...sums]
    .map(
      ([unit, { all, missing }]) =>
        `${numberOf(addQuantities(all, -missing), language)}/${numberOf(all, language)} ${unit}`,
    )
    .join(', ');
}

/** The first products' names, each product once, then how many more; the words of an order with none. */
function productsOf(t: TFunction, lines: readonly OrderLine[]) {
  if (lines.length === 0) return t('orders.noProducts');
  const names = [...new Map(lines.map(({ productId, name }) => [productId, name])).values()];
  const named = names.slice(0, NAMED).join(', ');
  const more = names.length - NAMED;
  return more > 0 ? `${named} ${t('orders.andMore', { n: more })}` : named;
}

/** The day said for the delivery; none once the order is finished. */
function dayLineOf(t: TFunction, order: Order, today: string, language: Language) {
  if (order.state === 'fulfilled' || order.state === 'cancelled') return undefined;
  const day = owedDayOf(order);
  if (day === undefined) return t('orders.noDeliverDay');
  if (day === today) return t('orders.deliversToday');
  if (day === addDays(today, 1)) return t('orders.deliversTomorrow');
  return t('orders.deliversOn', { day: shownDay(day, language) });
}

/** What a row of the orders' list says of an order's goods (the company's setting `rowGoods`): the pieces a unit (none with no product), the products, the delivery day and, where the last delivery note was cancelled with a reason, the order page's sentence of it. A part delivered counts the whole order. */
export function orderGoods(t: TFunction, order: Order, today: string, language: Language) {
  const { lines, dropped, state } = order;
  return {
    pieces: lines.length === 0 ? undefined : piecesOf(lines, language),
    products: productsOf(t, lines),
    day: dayLineOf(t, order, today, language),
    dropped:
      state === 'confirmed' && dropped?.reason !== undefined
        ? t('orders.droppedWhy', { number: dropped.number, reason: dropped.reason })
        : undefined,
  };
}
