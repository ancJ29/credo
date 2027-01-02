// An order's goods counted at the company's counting step (`count` of its line): what is there of what is left to
// deliver, the hand's moves the count takes the place of, and the customer's answers to a shortage. Pure: the server,
// the page and the fake alike ask it. A company with no counting step, or an order never counted, is as it was.
import { statusOf } from './flow';
import type { FlowConfig } from './flow-config';
import { REPACK_RULE, repackTo } from './flow-read';
import { FLOW_KINDS } from './kinds';
import {
  type AskedLine,
  type GivenUp,
  mayGoOutside,
  type Order,
  type OrderLine,
  type OrderMessage,
  partOf,
  restOf,
  sameGoods,
  type ShortAnswer,
  SHORT_ANSWERS,
  totalOf,
} from './orders';
import { givesNow } from './orders-flow';
import { type PickCell, cellsLess, cellsWithin } from './picks';
import { thousandthsOf } from './quantity';

const countOf = (flow: FlowConfig) => flow.kinds['order']?.count;

const standsAt = (flow: FlowConfig, order: Order) => statusOf(FLOW_KINDS, flow, 'order', order);

/** Whether the goods of this order are here to be counted or given: confirmed, with no delivery note, not sent
 * outside and nothing of it on its way back. */
const atHand = (order: Order) =>
  order.state === 'confirmed' &&
  order.request === null &&
  order.outside === undefined &&
  order.returning !== true;

/** What was counted as missing, as this company reads it: none where its line counts nothing now. */
export const shortOf = (flow: FlowConfig, order: Pick<Order, 'count'>): readonly AskedLine[] =>
  (countOf(flow) && order.count?.short) || [];

/** Whether an order may be handed over outside ("Giao ngoài") as it stands: as `mayGoOutside` and `givesNow` say,
 * and with nothing short, since that hands over the whole order, what is missing too. */
export const goesOutsideNow = (flow: FlowConfig, order: Order): boolean =>
  mayGoOutside(order) && givesNow(flow, order) && shortOf(flow, order).length === 0;

/** Whether an order's goods may be counted where it stands: at the counting step or the one beside it, with
 * products to count. */
export function mayCount(flow: FlowConfig, order: Order): boolean {
  const count = countOf(flow);
  if (!count || order.lines.length === 0 || !atHand(order)) return false;
  const at = standsAt(flow, order);
  return at === count.at || at === count.short;
}

/** Whether a move by hand is one the count makes instead: from the counting step on or aside, and from the step
 * beside it on or back. An order with no products is moved by hand as ever. */
export function countReplaces(flow: FlowConfig, order: Order, to: string): boolean {
  const count = countOf(flow);
  if (!count || order.lines.length === 0) return false;
  const from = standsAt(flow, order);
  return (
    (from === count.at && (to === count.next || to === count.short)) ||
    (from === count.short && (to === count.next || to === count.at))
  );
}

/** Where a correction of a confirmed order takes it. A company that repacks (`repacksOnCorrect`): as `repackTo`
 * says. Any other: other goods than an order with something short holds take it to the counting step, to be counted
 * anew, unless it stands there; nowhere else would the shortage be asked again. */
export function correctionTo(
  flow: FlowConfig,
  order: Order,
  lines: Parameters<typeof sameGoods>[1],
  message: OrderMessage | null | undefined,
  repacks: boolean,
) {
  if (repacks) return repackTo(flow, order, lines, message);
  const at = countOf(flow)?.at;
  return at === undefined ||
    shortOf(flow, order).length === 0 ||
    sameGoods(order.lines, lines) ||
    standsAt(flow, order) === at
    ? undefined
    : { status: at, rule: REPACK_RULE };
}

/** Whether a shortage names only what is left to deliver, size by size: each product one of the rest, no more of it
 * than is left, and a picked line by its cells. */
export function shortWithin(
  order: Pick<Order, 'lines' | 'delivered'>,
  short: readonly AskedLine[],
) {
  const rest = restOf(order);
  return short.every(({ productId, quantity, cells }) => {
    const left = rest.find((line) => line.productId === productId);
    if (!left || thousandthsOf(quantity) > thousandthsOf(left.quantity)) return false;
    return left.picks
      ? cells !== undefined && cellsWithin(left.picks.cells, cells) !== null
      : cells === undefined;
  });
}

/** What of some lines is not short, as a give asks it: each line less what is missing of it, one wholly missing
 * left out. */
function askedHere(lines: readonly OrderLine[], short: readonly AskedLine[]): AskedLine[] {
  return lines.flatMap(({ productId, quantity, picks }) => {
    const missing = short.find((one) => one.productId === productId);
    const left = thousandthsOf(quantity) - thousandthsOf(missing?.quantity ?? 0);
    if (left <= 0) return [];
    const cells: PickCell[] | undefined = picks && cellsLess(picks.cells, missing?.cells ?? []);
    return [{ productId, quantity: left / 1000, ...(cells ? { cells } : {}) }];
  });
}

/** What is here of an order, priced: what is left to deliver less what is short; the whole rest where the company
 * counts nothing or the order was never counted. */
export function hereOf(flow: FlowConfig, order: Pick<Order, 'lines' | 'delivered' | 'count'>) {
  const short = shortOf(flow, order);
  const rest = restOf(order);
  return short.length === 0 ? rest : (partOf(order, askedHere(rest, short)) ?? []);
}

/** The lines a give carries (`partOf`), never more than was counted: asked none, what is here. Null as `partOf`'s,
 * and where more is asked than is here. */
export function giveOf(
  flow: FlowConfig,
  order: Pick<Order, 'lines' | 'delivered' | 'count'>,
  asked: readonly AskedLine[] | undefined,
): OrderLine[] | null {
  if (shortOf(flow, order).length === 0) return partOf(order, asked);
  const here = hereOf(flow, order);
  if (asked === undefined) return here.length > 0 ? here : null;
  const within = asked.every(({ productId, quantity, cells }) => {
    const line = here.find((one) => one.productId === productId);
    if (!line || thousandthsOf(quantity) > thousandthsOf(line.quantity)) return false;
    return !cells || (line.picks !== undefined && cellsWithin(line.picks.cells, cells) !== null);
  });
  return within ? partOf(order, asked) : null;
}

/** The answers a shortage may be given now: giving what is there and going without the rest only where something is
 * there, waiting only where the company says where what is left goes. None where nothing is short. */
export function answersOf(flow: FlowConfig, order: Order): ShortAnswer[] {
  if (shortOf(flow, order).length === 0 || !atHand(order)) return [];
  const here = hereOf(flow, order).length > 0;
  const waits = flow.kinds['order']?.rest !== undefined;
  return SHORT_ANSWERS.filter((answer) => (answer === 'wait' ? waits : here));
}

/** The step an answer takes the order to; asked only of an answer `answersOf` offers. */
export const answerLands = (flow: FlowConfig, answer: ShortAnswer): string =>
  answer === 'wait' ? flow.kinds['order'].rest! : countOf(flow)!.next;

/** Cells of two lots of one product, each combination once. */
const cellsAdded = (was: readonly PickCell[], more: readonly PickCell[]): PickCell[] => {
  const same = (one: PickCell, other: PickCell) =>
    JSON.stringify(Object.entries(one.of).sort()) ===
    JSON.stringify(Object.entries(other.of).sort());
  return [
    ...was.map((cell) => {
      const added = more.find((one) => same(cell, one));
      return added
        ? {
            of: cell.of,
            quantity: (thousandthsOf(cell.quantity) + thousandthsOf(added.quantity)) / 1000,
          }
        : cell;
    }),
    ...more.filter((cell) => !was.some((one) => same(one, cell))),
  ];
};

/** An order whose customer goes without what is short: its own lines lowered to what was delivered and what is
 * here, amounts and total worked out again, a product with nothing of it gone, and what went kept in `givenUp` with no
 * price. The shortage is emptied, so that nothing is lowered twice. */
export function withoutShort(flow: FlowConfig, order: Order): Order {
  const short = shortOf(flow, order);
  const rest = restOf(order);
  const here = hereOf(flow, order);
  const given: GivenUp[] = [...(order.givenUp ?? [])];
  const lines = order.lines.flatMap((line) => {
    const missing = short.find((one) => one.productId === line.productId);
    if (!missing) return [line];
    const { productId, code, name, unit, picks } = line;
    const cells = picks && missing.cells && cellsLess(picks.cells, missing.cells);
    const gone: GivenUp = {
      productId,
      code,
      name,
      unit,
      quantity: missing.quantity,
      ...(picks && missing.cells ? { picks: { fields: picks.fields, cells: missing.cells } } : {}),
    };
    const at = given.findIndex((one) => one.productId === productId);
    if (at < 0) given.push(gone);
    else {
      const was = given[at];
      given[at] = {
        ...gone,
        quantity: (thousandthsOf(was.quantity) + thousandthsOf(gone.quantity)) / 1000,
        ...(was.picks && gone.picks
          ? {
              picks: {
                fields: gone.picks.fields,
                cells: cellsAdded(was.picks.cells, gone.picks.cells),
              },
            }
          : {}),
      };
    }
    const quantity = (thousandthsOf(line.quantity) - thousandthsOf(missing.quantity)) / 1000;
    if (quantity <= 0) return [];
    const amountHere = here.find((one) => one.productId === productId)?.amount ?? 0;
    const amountLeft = rest.find((one) => one.productId === productId)!.amount ?? 0;
    return [
      {
        ...line,
        quantity,
        ...(line.amount === undefined ? {} : { amount: line.amount - amountLeft + amountHere }),
        ...(picks && cells ? { picks: { fields: picks.fields, cells } } : {}),
      },
    ];
  });
  const { total: _was, ...kept } = order;
  const total = totalOf(lines);
  return {
    ...kept,
    lines,
    ...(total === undefined ? {} : { total }),
    count: { ...order.count!, short: [], answer: 'drop' },
    givenUp: given,
  };
}
