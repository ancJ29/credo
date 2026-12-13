import {
  addDays,
  asShown,
  newestOrdersFirst,
  type Order,
  ORDER_LIST_DAYS,
  type OrderDoc,
} from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import type { Api } from '../src/api';
import { deliveryAt } from './deliveries';
import type { Spied } from './open';

type Days = Pick<Api, 'ordersCopy' | 'deliveriesCopy'>;

/** A day's orders as the day holds them, each with its version. */
export async function orderDocsOn(api: Days, day: string): Promise<OrderDoc[]> {
  const copy = await api.ordersCopy(day, '');
  if (!copy.changed) throw new Error('a copy asked with no version is sent whole');
  return copy.data.records;
}
/** One order of the day with its version, as a screen shows it beside its request. */
export async function orderAt(api: Days, day: string, id: string): Promise<OrderDoc> {
  const { v, record } = (await orderDocsOn(api, day)).find((one) => one.record.id === id)!;
  const { request } = record;
  const live = request && (await deliveryAt(api, request.day, request.id));
  return { v, record: asShown(record, live?.record) };
}

/** The days' copies hold these orders, each on its own day. */
export function holdOrders(spied: Spied, orders: readonly Order[]) {
  const docs = orders.map((record, n) => ({ v: demoId(8000 + n), record }));
  spied.ordersCopy.mockImplementation((day) =>
    Promise.resolve({
      changed: true,
      version: demoId(8999),
      data: { records: docs.filter(({ record }) => record.day === day) },
    }),
  );
}

/** The days' copies as the fake answers them, each order changed; `before` is waited for first. */
export function changeOrders(
  spied: Spied,
  original: Api,
  change: (order: OrderDoc) => OrderDoc,
  before?: Promise<unknown>,
) {
  spied.ordersCopy.mockImplementation(async (day, version) => {
    await before;
    const read = await original.ordersCopy(day, version);
    if (!read.changed) return read;
    return { ...read, data: { ...read.data, records: read.data.records.map(change) } };
  });
}

/** The days a page read, in the order it asked for them. */
export const orderDaysRead = (spied: Spied) => spied.ordersCopy.mock.calls.map(([day]) => day);
/** The orders of the seven days that end on `today`, each as a screen shows it, the newest first. */
export async function weekOf(api: Days, today: string): Promise<Order[]> {
  const days = Array.from({ length: ORDER_LIST_DAYS }, (_, back) => addDays(today, -back));
  const shown = days.map(async (day) => {
    const docs = await orderDocsOn(api, day);
    return await Promise.all(docs.map(({ record }) => orderAt(api, day, record.id)));
  });
  return (await Promise.all(shown))
    .flat()
    .map(({ record }) => record)
    .sort(newestOrdersFirst);
}
