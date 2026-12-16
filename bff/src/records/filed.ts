import {
  type DeliveryRequest,
  type FiledKind,
  isWrongDate,
  madeOn,
  type Order,
  type StockMove,
  WRONG_DATE,
} from '@credo/shared';
import { HttpError } from '../errors';
import { deliveriesOf } from './deliveries';
import { ordersOf } from './orders';
import type { TenantStorage } from './records';
import { stockMovesOf } from './stock';
import { mustFind, readWhole, type WholeList } from './whole';

/** Each filed kind's list of a day, by the kind's name in `FILED` (`shared/src/ids.ts`): a kind added there
 * must be added here, or this does not compile. The id of a record says the day it was made, so the list that
 * holds it is found from the id alone. */
export const FILED_LISTS = {
  orders: ordersOf,
  deliveries: deliveriesOf,
  stockMoves: stockMovesOf,
} as const satisfies Record<FiledKind, (day: string) => WholeList<{ id: string }>>;

/** The record each filed kind keeps, by the kind's name. */
type Filed = { orders: Order; deliveries: DeliveryRequest; stockMoves: StockMove };

/** The list that holds the record of this id: its kind's list of the day the id says. The id is one the
 * route's schema has passed as that kind's, so its day is a real one. */
export const listOf = <Kind extends FiledKind>(kind: Kind, id: string) =>
  FILED_LISTS[kind](madeOn(id) as string) as WholeList<Filed[Kind]>;

/** A record by its id alone, with its version, as its day's list stands, or a 404. */
export const findFiled = async <Kind extends FiledKind>(
  storage: TenantStorage,
  kind: Kind,
  id: string,
) => mustFind(await readWhole(storage, listOf(kind, id)), id);

/** A new record's id is held against the server's own date: its day may be one day either way from it, and
 * more is a 400 (`WRONG_DATE`), the device's date being wrong. Judged after the search for an add pressed
 * before, so one pressed again after midnight still finds its record, on the day it was first pressed. */
export function mustBeToday(id: string, now: number) {
  if (isWrongDate(id, new Date(now).toISOString().slice(0, 10))) {
    throw new HttpError(400, 'Bad request', { details: WRONG_DATE });
  }
}
