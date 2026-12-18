import {
  addDays,
  type DeliveryRequest,
  madeDaysFor,
  madeOn,
  type StoredDeliveries,
} from '@credo/shared';
import { DEMO_TODAY, demoId } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';
import type { Api } from '../src/api';
import { DICTIONARIES } from '../src/i18n';
import type { Spied } from './open';

type Days = Pick<Api, 'deliveriesCopy'>;

/** The deliveries made on a day (the day their ids say) whole, as a device that holds none is sent them. */
export async function dayOf(api: Days, madeDay: string): Promise<StoredDeliveries> {
  const copy = await api.deliveriesCopy(madeDay, '');
  if (!copy.changed) throw new Error('a copy asked with no version is sent whole');
  return copy.data;
}
/** The requests for a delivery day, from every list they may have been made in, in the order of their numbers. */
export const requestsOn = async (api: Days, day: string) =>
  (await Promise.all(madeDaysFor(day, addDays(DEMO_TODAY, 1)).map((made) => dayOf(api, made))))
    .flatMap(({ records }) => records.map(({ record }) => record))
    .filter((one) => one.day === day)
    .sort((a, b) => a.number.localeCompare(b.number));
/** One request with its version, in the list of the day its id says it was made (the `day` is the one it is for). */
export const deliveryAt = async (api: Days, _day: string, id: string) =>
  (await dayOf(api, madeOn(id)!)).records.find(({ record }) => record.id === id)!;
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

/** The days' copies hold these requests and no closed day, each request in the list of the day it was made. */
export function holdRequests(spied: Spied, requests: readonly DeliveryRequest[]) {
  const docs = requests.map((record, n) => ({ v: demoId(9000 + n), record }));
  spied.deliveriesCopy.mockImplementation((day) =>
    Promise.resolve({
      changed: true,
      version: demoId(9999),
      data: { records: docs.filter(({ record }) => madeOn(record.id) === day) },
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

/** The made-days the pages read for a delivery day (`useMadeDays`): the 90 days of `madeDaysFor` (more for a range, `to`), as `daysRead` lists them sorted. */
export const windowFor = (day: string, to: string = day) =>
  madeDaysFor(day, addDays(DEMO_TODAY, 1), to).sort();

/** The days a page read, in the order it asked for them. */
export const daysRead = (spied: Spied) => spied.deliveriesCopy.mock.calls.map(([day]) => day);

/** Waits until every day of a page's window is held: a whole list draws no line, so the lines a list draws while it reads on (`madeDays.growing`) or stopped (`madeDays.stopped`) are gone. */
export const wholeLine = (language: 'en' | 'vi' = 'en') => {
  const words = DICTIONARIES[language].madeDays;
  const said = (text: string) => new RegExp(`^${text.split(':')[0]}`);
  return waitFor(
    () => {
      expect(document.querySelector('[data-made-days="whole"]')).not.toBeNull();
      expect(screen.queryByText(said(words.growing))).toBeNull();
      expect(screen.queryByText(said(words.stopped))).toBeNull();
    },
    { timeout: 5000 },
  );
};
/** The line a page draws while it reads on: the words of `madeDays.growing` up to the day. */
export const growingLine = (language: 'en' | 'vi' = 'en') => {
  const words = DICTIONARIES[language].madeDays;
  const start = words.growing.replace('{{noun}}', words.noun.deliveries).split('{{day}}')[0];
  return new RegExp(`^${start}`);
};
