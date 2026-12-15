import type { DeliveryRequest, StoredDeliveries } from '@credo/shared';
import { demoId } from '@credo/shared/demo';
import type { Api } from '../src/api';
import type { Spied } from './open';

type Days = Pick<Api, 'deliveriesCopy'>;

/** A day's deliveries whole, as a device that holds none is sent them. */
export async function dayOf(api: Days, day: string): Promise<StoredDeliveries> {
  const copy = await api.deliveriesCopy(day, '');
  if (!copy.changed) throw new Error('a copy asked with no version is sent whole');
  return copy.data;
}
/** The day's requests, in the order they were made. */
export const requestsOn = async (api: Days, day: string) =>
  (await dayOf(api, day)).records.map(({ record }) => record);
/** One request of the day with its version. */
export const deliveryAt = async (api: Days, day: string, id: string) =>
  (await dayOf(api, day)).records.find(({ record }) => record.id === id)!;
/** The drivers' days closed on the day. */
export const closedOn = async (api: Pick<Api, 'closedDaysCopy'>, day: string) => {
  const copy = await api.closedDaysCopy(day, '');
  if (!copy.changed) throw new Error('a copy asked with no version is sent whole');
  return copy.data.records.map(({ record }) => record);
};
/** The day's requests the signed-in person carries, none cancelled. */
export async function mineOn(api: Api, day: string) {
  const { user } = await api.me();
  return (await requestsOn(api, day)).filter(
    (one) => one.driver.id === user.person && one.state !== 'cancelled',
  );
}
/** The version a request of the day stands at, as the page that read the day sends it. */
export const versionAt = async (api: Days, day: string, id: string) =>
  (await deliveryAt(api, day, id)).v;

/** The days' copies hold these requests and no closed day, each request on its own day. */
export function holdRequests(spied: Spied, requests: readonly DeliveryRequest[]) {
  const docs = requests.map((record, n) => ({ v: demoId(9000 + n), record }));
  spied.deliveriesCopy.mockImplementation((day) =>
    Promise.resolve({
      changed: true,
      version: demoId(9999),
      data: { records: docs.filter(({ record }) => record.day === day) },
    }),
  );
}

/** The days' copies as the fake answers them, each request changed. */
export function changeRequests(
  spied: Spied,
  original: Api,
  change: (request: DeliveryRequest) => DeliveryRequest,
) {
  spied.deliveriesCopy.mockImplementation(async (day, version) => {
    const read = await original.deliveriesCopy(day, version);
    if (!read.changed) return read;
    const records = read.data.records.map((doc) => ({ ...doc, record: change(doc.record) }));
    return { ...read, data: { ...read.data, records } };
  });
}

/** The days a page read, in the order it asked for them. */
export const daysRead = (spied: Spied) => spied.deliveriesCopy.mock.calls.map(([day]) => day);
