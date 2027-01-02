import { addDays, madeDaysFor } from '@credo/shared';
import { useEffect } from 'react';
import { useMadeDays } from './copies';
import type { PageProps } from './page';
import { toSort } from './roundDraft';

/**
 * What the delivery notes' list offers to sort, for whoever `sorts`. `press`: the driver of the filter and the day
 * the person chose, or any where they chose none, lead to something (`toSort`); false until that is known. `unsaved`:
 * the driver and day of the first order changed on the sort page and not saved. An order kept of a day known to have
 * nothing to sort is dropped.
 */
export function useSortDue(
  page: PageProps,
  {
    sorts,
    made,
    day,
    to,
    driver,
    chosen,
  }: {
    sorts: boolean;
    /** The list's own read of the days `day` to `to`. */
    made: ReturnType<typeof useMadeDays>;
    day: string;
    to: string;
    driver: string;
    chosen: string | undefined;
  },
) {
  const today = page.today();
  // An order is made from today on. The list's own days hold all of it unless they end long before today; then
  // they are read as the sort page reads them.
  const newest = addDays(today, 1);
  const own = madeDaysFor(day, newest, to)[0] === newest;
  const others = useMadeDays('deliveries', today, page, today, { enabled: sorts && !own });
  const ahead = own ? made : others;
  const due = toSort(
    ahead.docs.map(({ record }) => record),
    today,
  );
  const press =
    sorts &&
    [...due].some((key) => {
      const [of, on] = key.split('/');
      return (driver === '' || of === driver) && (chosen === undefined || on === chosen);
    });
  const drafts: Record<string, unknown> = (sorts && page.lists?.read('roundDrafts')) || {};
  // Known only once every day is read: a day not read, or that could not be, may hold more.
  const none = ahead.whole ? Object.keys(drafts).filter((key) => !due.has(key)) : [];
  useEffect(() => {
    if (none.length === 0) return;
    const left = Object.entries(drafts).filter(([key]) => !none.includes(key));
    page.lists?.write('roundDrafts', Object.fromEntries(left));
  });
  const [unsaved] = Object.keys(drafts)
    .filter((key) => !none.includes(key))
    .map((key) => key.split('/') as [string, string])
    .filter(([, on]) => on >= today)
    .sort(([, a], [, b]) => a.localeCompare(b));
  return { press, unsaved };
}
