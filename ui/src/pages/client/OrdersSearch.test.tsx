import { customerIdOf } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import {
  addDays,
  dayCode,
  newestOrdersFirst,
  type Order,
  ORDER_LIST_DAYS,
  ORDER_NUMBERING,
} from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeState, readable } from '../../../tests/address';
import { choose } from '../../../tests/choose';
import { pagerWords } from '../../../tests/pager';
import { draw } from '../../../tests/render';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { createListKeep, forgetLists, type ListKeep } from '../../listKeep';
import { sceneParts } from '../../scene';
import { OrdersPage } from './OrdersPage';
import { SLOW } from '../../../tests/wait';

const words = DICTIONARIES.en;

/** The pager's range of `from` to `to` over `to` rows, as a search that leaves one page says it. */
const rangeOf = (from: number, to: number) =>
  words.pager.range
    .replace('{{from}}', String(from))
    .replace('{{to}}', String(to))
    .replace('{{total}}', String(to));
const root = { name: 'root', root: true, permissions: {} };
const viewer = { name: 'Xem', root: false, permissions: { 'orders.canView': true } };
const user = userEvent.setup({ delay: null });
// The first draw of the page and a test of many searches outlast the default 1 s and 5 s when a whole
// gate loads the Mac (batch 15: the file took 11.1 s, 6.2 s before); the siblings' limits, said as they say them.
/** The data set's nth order's code, in the order they were made. */
const ord = (n: number) => DEMO_ORDERS[n - 1].number;
const scope = { client: 'minh-phat', person: 'root' };
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
/** The customer the demo's draft was written for (a customer's record, never a walk-in buyer). */
const draftCustomer = (() => {
  const { customer } = draft;
  if ('walkIn' in customer) throw new Error('the demo’s draft is for a customer');
  return customer;
})();

const day = (value: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(Date.parse(`${value}T00:00:00Z`));

/** The last day of each week before the first. */
const lastDays = [1, 2, 3, 4, 5].map((week) => addDays(DEMO_TODAY, -week * ORDER_LIST_DAYS));

function Probe() {
  return <output aria-label="address">{useLocation().search}</output>;
}
const address = () => screen.getByLabelText('address').textContent;

/** The day a far order was made, well before the weeks shown, and its code. */
const FAR = addDays(DEMO_TODAY, -40);
const FAR_CODE = dayCode(ORDER_NUMBERING, FAR, 3);
/** The numbers of the two drafts a `placed` fixture adds. */
const [WALK_IN, PLACED] = ['DH-9WALK', 'DH-9PLCD'];

type Fixture = {
  /** One order made on `FAR`, coded as the third of its day. */
  far?: boolean;
  /** Orders in the week as the data set holds it (the default), or this many drafts of today, each cloned with a number of its own. */
  clones?: number;
  /** No order in any week. */
  none?: boolean;
  /** Two drafts of today more: a walk-in buyer's, and one placed the day before it was typed in. */
  placed?: boolean;
  /** One order of the week before, of a customer no order of the first week has. */
  older?: boolean;
  lists?: ListKeep;
  as?: typeof root;
  /** The weeks before today are read once this is resolved. */
  gate?: Promise<void>;
  /** The code the customers' copy gives `draft`'s customer today, the orders keeping the one they were written with; `null` is no copy of the customers. */
  codeNow?: string | null;
};

/** The orders page as the app routes it at `path`, over the week `fixture` says. */
function drawn(
  path: string,
  { clones, none, placed, older, far, lists, as = root, gate, codeNow }: Fixture = {},
) {
  const { api, shrink } = sceneParts({ language: 'en' });
  if (codeNow !== undefined) {
    const original = api.customersCopy.bind(api);
    vi.spyOn(api, 'customersCopy').mockImplementation(async (version) => {
      if (codeNow === null) throw new ApiError(500);
      const copy = await original(version);
      if (!copy.changed) return copy;
      const records = copy.data.records.map((one) =>
        one.record.id === draftCustomer.id
          ? { ...one, record: { ...one.record, code: codeNow } }
          : one,
      );
      return { ...copy, data: { ...copy.data, records } };
    });
  }
  const original = api.ordersCopy.bind(api);
  const holding = (orders: Order[]) => ({
    changed: true as const,
    version: demoId(8999),
    data: { records: orders.map((record, at) => ({ v: demoId(8000 + at), record })) },
  });
  const ordersCopy = vi.spyOn(api, 'ordersCopy').mockImplementation(async (day, version) => {
    if (none) return holding([]);
    if (day <= addDays(DEMO_TODAY, -ORDER_LIST_DAYS)) {
      await gate;
      const last = lastDays.includes(day);
      return holding(
        older && last
          ? [
              {
                ...draft,
                id: demoId(Number(day.replaceAll('-', ''))),
                number: 'DH-00099',
                day,
                customer: { ...draft.customer, code: 'KH-099', name: 'Khách cũ' },
              },
            ]
          : far && day === FAR
            ? [
                {
                  ...draft,
                  id: demoId(9100),
                  number: FAR_CODE,
                  day,
                  customer: { ...draft.customer, name: 'Khách xa' },
                },
              ]
            : [],
      );
    }
    if (placed && day === DEMO_TODAY) {
      const read = await original(day, version);
      if (!read.changed) return read;
      const more: Order[] = [
        {
          ...draft,
          id: demoId(9201),
          number: WALK_IN,
          customer: { walkIn: true, name: 'Khách lẻ', extra: {} },
        },
        { ...draft, id: demoId(9202), number: PLACED, orderedOn: addDays(DEMO_TODAY, -1) },
      ];
      const records = more.map((record, at) => ({ v: demoId(9300 + at), record }));
      return { ...read, data: { records: [...read.data.records, ...records] } };
    }
    if (clones === undefined) return await original(day, version);
    return holding(
      day === DEMO_TODAY
        ? Array.from({ length: clones }, (_, at) => ({
            ...draft,
            id: demoId(700 + at),
            number: `DH-9${String(at + 1).padStart(4, '0')}`,
          }))
        : [],
    );
  });
  const props = {
    api,
    user: as,
    onSignedOut: () => {},
    onForbidden: () => {},
    today: () => DEMO_TODAY,
    shrink,
    lists,
  };
  return {
    /** The weeks read, a call a day. */
    // (the first week reads tomorrow's list too)
    weeksRead: () => (ordersCopy.mock.calls.length - 1) / ORDER_LIST_DAYS,
    /** The days asked that no week shown holds: before the seven days, or after tomorrow. */
    strays: () =>
      ordersCopy.mock.calls
        .map(([asked]) => asked)
        .filter(
          (asked) =>
            asked < addDays(DEMO_TODAY, 1 - ORDER_LIST_DAYS) || asked > addDays(DEMO_TODAY, 1),
        ),
    ...draw(
      <>
        <Routes>
          <Route path="/orders" element={<OrdersPage {...props} />} />
          <Route path="/orders/:id" element={<p>an order opened</p>} />
        </Routes>
        <Probe />
      </>,
      'en',
      path,
    ),
  };
}

const sorted = [...DEMO_ORDERS].sort(newestOrdersFirst);
/** The phone's row of the order with this number: the whole row is a link, its line under the customer's name holding the number. */
const rowOf = (number: string) => ({
  name: (_: string, element: Element) => (element.textContent ?? '').includes(number),
});
const named = (order: Order) => rowOf(order.number);
/** The numbers of the table's rows, or of a phone's rows by the number each names. */
const numbers = () =>
  screen
    .getAllByRole('row')
    .filter((row) => !row.hasAttribute('data-band'))
    .slice(1)
    .map((row) => row.querySelector('td')?.textContent);
const phoneRows = () =>
  screen
    .getAllByRole('link')
    .filter((link) => /^\/orders\/(?!new$)/.test(link.getAttribute('href') ?? ''));
const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: words.staff.search });
const search = async (text: string) => {
  await user.clear(box());
  await user.type(box(), `${text}{Enter}`);
};
/** A day group's head on a phone: today's and yesterday's named, then the day and the count found. */
const dayHeadOf = (value: string, count: number) =>
  words.orders.dayHead
    .replace(
      '{{day}}',
      value === DEMO_TODAY
        ? `${words.orders.dayToday} · ${day(value)}`
        : value === addDays(DEMO_TODAY, -1)
          ? `${words.orders.dayYesterday} · ${day(value)}`
          : day(value),
    )
    .replace('{{count}}', String(count));
const earlier = () => screen.queryByRole('button', { name: words.orders.earlier });

/** The line of a search that finds nothing, whatever day it says it reads from. */
const noMatchFor = (q: string) =>
  new RegExp(`^${words.orders.noMatchSearchSince.replace('{{q}}', q).replace('{{day}}', '.+')}$`);

describe('the orders’ search and pages', () => {
  beforeEach(hideByWidthNow);

  it('on a phone the orders’ title row holds the title and, for whoever may edit orders, the “+”, with the search box always shown under it, no icon and no “Cancel”; a search narrows the day groups, each headed by its day and the count found that day, and writes the search in the address’s f', async () => {
    atWidth('phone');
    drawn('/orders');
    await screen.findByRole('link', named(sorted[0]));
    expect(screen.getByRole('heading', { level: 2, name: words.nav.orders })).toBeTruthy();
    expect(screen.getByRole('link', { name: words.orders.new })).toBeTruthy();
    expect(phoneRows()).toHaveLength(DEMO_ORDERS.length);

    expect(box().placeholder).toBe(words.orders.searchPlaceholder);
    expect(document.activeElement).not.toBe(box());
    expect(screen.queryByRole('button', { name: words.parts.cancel })).toBeNull();
    await user.type(box(), 'hoai nam');
    // the urgent one among them is a group of its own above the days; then order 16 or 13 on the 4th, 11 and 9 on the 3rd, 6 and 2
    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      words.orders.urgentGroup.replace('{{count}}', '1'),
      dayHeadOf('2026-11-04', 1),
      dayHeadOf('2026-11-03', 2),
      dayHeadOf('2026-11-01', 1),
      dayHeadOf('2026-10-29', 1),
    ]);
    expect(phoneRows()).toHaveLength(6);
    expect(readable(address())).toBe('?{"q":"hoai nam"}');

    await user.click(screen.getByRole('button', { name: words.staff.searchClear }));
    expect(box().value).toBe('');
    expect(screen.getByRole('heading', { level: 2, name: words.nav.orders })).toBeTruthy();
    expect(phoneRows()).toHaveLength(DEMO_ORDERS.length);
    expect(address()).toBe('');
  });

  it('at a tablet’s width (768 to 1199) the orders are rows, not a table: the urgent group, a head a day, a page of 20 and its pager, the status in the bar and the other filters in “More”', async () => {
    atWidth('rows');
    drawn('/orders');
    await screen.findByRole('link', named(sorted[0]), SLOW);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 3 })[0].textContent).toBe(
      words.orders.urgentGroup.replace('{{count}}', '1'),
    );
    expect(phoneRows()).toHaveLength(DEMO_ORDERS.length);
    expect(screen.getByRole('combobox', { name: words.orders.filterStatus })).toBeTruthy();
    expect(screen.getByRole('button', { name: words.staff.filterMore })).toBeTruthy();
  });

  it('at a tablet’s width a size chosen under the pager cuts the rows to the page', async () => {
    atWidth('rows');
    drawn('/orders', { clones: 21 });
    await screen.findByText(pagerWords.range(1, 20, 21));
    expect(phoneRows()).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: pagerWords.goTo(2) }));
    await waitFor(() => expect(phoneRows()).toHaveLength(1));
  });

  it('finds an order by the customer’s code of today as well as by the code it was written with, and by the one kept alone where the customers’ copy is not there', async () => {
    atWidth('wide');
    drawn('/orders', { codeNow: 'MOI-77' });
    await screen.findByText(ord(16), {}, SLOW);
    const ofCustomer = DEMO_ORDERS.filter(
      (order) => customerIdOf(order.customer) === draftCustomer.id,
    ).map((order) => order.number);
    expect(ofCustomer.length).toBeGreaterThan(0);

    await search('moi-77');
    await waitFor(() => expect(numbers().sort()).toEqual(ofCustomer.sort()));
    await search(draftCustomer.code);
    await waitFor(() => expect(numbers().sort()).toEqual(ofCustomer.sort()));
  });

  it('finds by the code kept in the order where the customers’ copy cannot be read', async () => {
    atWidth('wide');
    drawn('/orders', { codeNow: null });
    await screen.findByText(ord(16), {}, SLOW);
    await search(draftCustomer.code);
    await waitFor(() => expect(numbers().length).toBeGreaterThan(0));
    await search('moi-77');
    expect(await screen.findByText(noMatchFor('moi-77'))).toBeTruthy();
  });

  it('on a phone a press on an order’s row opens it', async () => {
    atWidth('phone');
    drawn('/orders');
    await user.click(await screen.findByRole('link', named(sorted[0])));
    expect(await screen.findByText('an order opened')).toBeTruthy();
  });

  it('a phone’s title row without the “+” for whoever may not edit orders', async () => {
    atWidth('phone');
    drawn('/orders', { as: viewer });
    await screen.findByRole('link', named(sorted[0]));
    expect(box()).toBeTruthy();
    expect(screen.queryByRole('link', { name: words.orders.new })).toBeNull();
  });

  it('a search finds an order by its number, its customer’s code, its customer’s name typed without accents or its phone in any typed form, its driver’s name, or its state’s word', async () => {
    atWidth('wide');
    drawn('/orders');
    await screen.findByText(ord(16), {}, SLOW);

    await search(ord(12).toLowerCase());
    expect(numbers()).toEqual([ord(12)]);
    await search('kh-006');
    expect(numbers()).toEqual([ord(12), ord(6)]);
    await search('phuoc loc');
    expect(numbers()).toEqual([ord(11), ord(5)]);
    await search('0908-220-004');
    expect(numbers()).toEqual([ord(11), ord(5)]);
    await search('+84908220004');
    expect(numbers()).toEqual([ord(11), ord(5)]);
    // a phone typed in groups is one phone: not order 4, whose number held the last group
    await search('0908 220 004');
    expect(numbers()).toEqual([ord(11), ord(5)]);
    await search('vo thanh tung');
    expect(numbers()).toEqual([ord(12), ord(10), ord(8), ord(5), ord(3), ord(1)]);
    await search(words.orders.state.cancelled);
    expect(numbers()).toEqual([ord(4)]);
    await search(words.orders.state.draft);
    expect(numbers()).toEqual([ord(15), ord(17), ord(7)]);
    // the day and the address are not searched
    await search('nov');
    expect(screen.queryByRole('table')).toBeNull();
    await search('tan binh');
    expect(screen.queryByRole('table')).toBeNull();
  }, 30_000);

  it('from 768 the search box sits above the table and narrows it; a search that finds nothing says so, with “Clear filters”, and the week before is offered under it', async () => {
    atWidth('wide');
    const { weeksRead } = drawn('/orders', { older: true });
    await screen.findByText(ord(16), {}, SLOW);
    const table = screen.getByRole('table');
    expect(box().compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box().placeholder).toBe(words.orders.searchPlaceholder);
    expect(screen.queryByRole('button', { name: words.staff.filtersClear })).toBeNull();

    await search('bao long');
    expect(numbers()).toEqual([ord(12), ord(6)]);
    // a search that leaves one page still says how many it found
    expect(screen.getByText(rangeOf(1, 2))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.staff.filtersClear }));
    expect(box().value).toBe('');
    expect(numbers()).toHaveLength(DEMO_ORDERS.length);
    expect(address()).toBe('');

    await search('khach cu');
    expect(screen.getByText(noMatchFor('khach cu'))).toBeTruthy();
    // from 768 the bar's filter-off icon is the one “Clear filters”
    expect(screen.getAllByRole('button', { name: words.staff.filtersClear })).toHaveLength(1);
    expect(screen.queryByRole('table')).toBeNull();
    expect(earlier()).toBeTruthy();
    // a search reads the weeks shown: the week before's order is found once that week is shown
    await user.click(earlier()!);
    await waitFor(() => expect(numbers()).toEqual(['DH-00099']));
    expect(readable(address())).toBe('?{"q":"khach cu"}');
    // the week before alone: the first was just read
    expect(weeksRead()).toBe(2);
  }, 30_000);

  it('on a phone “Bỏ tìm kiếm” under a search that finds nothing empties the box and gives every day back, the title and the box staying', async () => {
    atWidth('phone');
    drawn('/orders');
    await screen.findByRole('link', named(sorted[0]));
    await user.type(box(), 'zzzz');
    expect(screen.getByText(noMatchFor('zzzz'))).toBeTruthy();

    // a search alone leaves nothing: its way out takes the words off, the filters being untouched
    await user.click(screen.getByRole('button', { name: words.staff.searchOff }));
    expect(box().value).toBe('');
    expect(screen.getByRole('heading', { level: 2, name: words.nav.orders })).toBeTruthy();
    expect(phoneRows()).toHaveLength(DEMO_ORDERS.length);
  });

  it('from 768, 21 orders give a page of 20 and the pager, and “Show previous 7 days” is drawn on the last page alone', async () => {
    atWidth('wide');
    drawn('/orders', { clones: 21 });
    await screen.findByText(pagerWords.range(1, 20, 21));
    expect(numbers()).toHaveLength(20);
    expect(earlier()).toBeNull();

    await user.click(screen.getByRole('button', { name: pagerWords.goTo(2) }));
    expect(readable(address())).toBe('?{"g":2}');
    expect(numbers()).toEqual(['DH-90001']);
    expect(earlier()).toBeTruthy();

    await search('90021');
    await waitFor(() => expect(readable(address())).toBe('?{"q":"90021"}'));
    expect(numbers()).toEqual(['DH-90021']);
    expect(earlier()).toBeTruthy();
  });

  it('a size chosen under the pager is written in the address and shows every order on one page', async () => {
    atWidth('wide');
    drawn('/orders', { clones: 21 });
    await screen.findByText(pagerWords.range(1, 20, 21));

    await choose(user, screen.getByRole('combobox', { name: words.pager.size }), '50');
    await waitFor(() => expect(readable(address())).toBe('?{"z":50}'));
    expect(numbers()).toHaveLength(21);
    expect(earlier()).toBeTruthy();
  });

  it('on a phone, 21 orders show 20 rows under their days and “Show 1 more”; “Show previous 7 days” is drawn once every row is shown, and the week before’s days join after them', async () => {
    atWidth('phone');
    drawn('/orders', { clones: 21, older: true });
    await screen.findByRole('button', { name: pagerWords.more(1) });
    expect(phoneRows()).toHaveLength(20);
    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      dayHeadOf(DEMO_TODAY, 21),
    ]);
    expect(earlier()).toBeNull();

    await user.click(screen.getByRole('button', { name: pagerWords.more(1) }));
    expect(phoneRows()).toHaveLength(21);
    expect(screen.queryByRole('button', { name: pagerWords.anyMore })).toBeNull();
    expect(address()).toBe('');

    await user.click(earlier()!);
    await screen.findByRole('link', rowOf('DH-00099'));
    expect(phoneRows()).toHaveLength(22);
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(2);
  });

  it('on a phone a search put back from the device fills the box, and emptied letter by letter every day comes back', async () => {
    const kept = JSON.stringify({ at: 1000, state: { q: 'long' } });
    const lists = createListKeep(
      {
        getItem: (key) => (key === 'credo.list.minh-phat.root.orders' ? kept : null),
        setItem: () => {},
        removeItem: () => {},
      },
      () => 1000,
      scope,
    );
    atWidth('phone');
    drawn('/orders', { lists });
    await waitFor(() => expect(box().value).toBe('long'));
    await user.type(box(), '{Backspace}{Backspace}{Backspace}{Backspace}');
    expect(box().value).toBe('');
    expect(phoneRows()).toHaveLength(DEMO_ORDERS.length);
    expect(screen.getByRole('heading', { level: 2, name: words.nav.orders })).toBeTruthy();
  });

  it('a bare address opens the orders as they were left on this device', async () => {
    const kept = JSON.stringify({ at: 1000, state: { q: 'bao long' } });
    const lists = createListKeep(
      {
        getItem: (key) => (key === 'credo.list.minh-phat.root.orders' ? kept : null),
        setItem: () => {},
        removeItem: () => {},
      },
      () => 1000,
      scope,
    );
    atWidth('phone');
    drawn('/orders', { lists });
    await screen.findByRole('link', rowOf(ord(12)));
    await waitFor(() => expect(readable(address())).toBe('?{"q":"bao long"}'));
    expect(box().value).toBe('bao long');
    expect(phoneRows()).toHaveLength(2);
  });

  it('a link’s search wins over the one kept and becomes the kept one', async () => {
    const kept = new Map([
      ['credo.list.minh-phat.root.orders', JSON.stringify({ at: 1000, state: { q: 'bao long' } })],
    ]);
    const lists = createListKeep(
      {
        getItem: (key) => kept.get(key) ?? null,
        setItem: (key, value) => void kept.set(key, value),
        removeItem: (key) => void kept.delete(key),
      },
      () => 1000,
      scope,
    );
    atWidth('wide');
    drawn(`/orders?f=${encodeState({ q: 'sua nha' })}`, { lists });
    await screen.findByText(ord(16));
    expect(numbers()).toEqual([ord(16), ord(10), ord(4)]);
    expect(box().value).toBe('sua nha');
    expect(JSON.parse(kept.get('credo.list.minh-phat.root.orders') ?? '{}')).toEqual({
      at: 1000,
      state: { q: 'sua nha' },
    });
  });

  it('an empty week keeps its empty line alone, with no search and no pager, and offers the week before', async () => {
    atWidth('wide');
    drawn('/orders', { none: true });
    await screen.findByText(words.orders.emptyDays.replace('{{days}}', '7'));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(earlier()).toBeTruthy();
  });

  it('an empty page names the days it shows: 7, then 14 after the week before is asked for', async () => {
    atWidth('wide');
    drawn('/orders', { none: true });
    expect(
      await screen.findByText(words.orders.emptyDays.replace('{{days}}', String(ORDER_LIST_DAYS))),
    ).toBeTruthy();
    await user.click(earlier()!);
    expect(
      await screen.findByText(
        words.orders.emptyDays.replace('{{days}}', String(2 * ORDER_LIST_DAYS)),
      ),
    ).toBeTruthy();
  });

  it('a phone’s empty week keeps its title row, with no search box', async () => {
    atWidth('phone');
    drawn('/orders', { none: true });
    await screen.findByText(words.orders.emptyDays.replace('{{days}}', '7'));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: words.nav.orders })).toBeTruthy();
    // the header's button and the empty page's own
    expect(screen.getAllByRole('link', { name: words.orders.new })).toHaveLength(2);
    expect(earlier()).toBeTruthy();
  });

  it('earlier twice, away and back: the three weeks are shown with the old order in them; a new sign-in shows one week', async () => {
    const store = new Map<string, string>();
    const keeping = (person: string) =>
      createListKeep(
        {
          getItem: (key) => store.get(key) ?? null,
          setItem: (key, value) => void store.set(key, value),
          removeItem: (key) => void store.delete(key),
        },
        () => 1000,
        { ...scope, person },
      );
    atWidth('wide');
    const first = drawn('/orders', { older: true, lists: keeping('root') });
    await screen.findByText(ord(16));
    await user.click(earlier()!);
    await waitFor(() => expect(numbers()).toContain('DH-00099'));
    await user.click(earlier()!);
    await waitFor(() =>
      expect(numbers().filter((number) => number === 'DH-00099')).toHaveLength(2),
    );
    first.unmount();

    // back from an order: the list opens as it was left
    const back = drawn('/orders', { older: true, lists: keeping('root') });
    await screen.findByText(ord(16));
    await waitFor(() =>
      expect(numbers().filter((number) => number === 'DH-00099')).toHaveLength(2),
    );
    expect(back.weeksRead()).toBe(3);
    back.unmount();

    // a person who signs in newly (their keep forgotten) sees one week
    forgetLists(
      {
        getItem: (key) => store.get(key) ?? null,
        setItem: (key, value) => void store.set(key, value),
        removeItem: (key) => void store.delete(key),
      },
      { ...scope, person: 'root' },
    );
    const fresh = drawn('/orders', { older: true, lists: keeping('root') });
    await screen.findByText(ord(16));
    expect(numbers()).not.toContain('DH-00099');
    expect(fresh.weeksRead()).toBe(1);
  });

  it('a week kept that is unreadable shows one week, and more than the browser keeps the days of shows those', async () => {
    for (const [weeks, opened] of [
      [0, 1],
      [1.5, 1],
      ['x', 1],
      [53, 5],
    ]) {
      const lists = createListKeep(
        {
          getItem: (key) =>
            key === 'credo.list.minh-phat.root.orderWeeks'
              ? JSON.stringify({ at: 1000, state: { weeks } })
              : null,
          setItem: () => {},
          removeItem: () => {},
        },
        () => 1000,
        scope,
      );
      atWidth('wide');
      const { weeksRead, unmount } = drawn('/orders', { lists });
      await screen.findByText(ord(16));
      expect(weeksRead()).toBe(opened);
      unmount();
    }
  });

  it('the list stays drawn while the week before is read, and the week’s rows are added under it', async () => {
    let release = () => {};
    const gate = new Promise<void>((done) => {
      release = done;
    });
    atWidth('wide');
    drawn('/orders', { older: true, gate });
    await screen.findByText(ord(16));
    // the first week's own read is held only for the weeks before: wait for the table
    const before = numbers();
    await user.click(earlier()!);
    expect(numbers()).toEqual(before);
    expect(screen.queryByRole('progressbar')).toBeNull();
    release();
    await waitFor(() => expect(numbers()).toEqual([...before, 'DH-00099']));
  });
  it('a typed code of an order made long before the weeks shown finds it at a phone under its own day, and nothing opens by itself', async () => {
    atWidth('phone');
    const { strays } = drawn('/orders', { far: true });
    await screen.findByRole('link', named(sorted[0]), SLOW);
    expect(strays()).toEqual([]);
    await search(FAR_CODE);
    const found = await screen.findByRole('link', rowOf(FAR_CODE), SLOW);
    expect(found).toBeTruthy();
    expect(screen.getByText(dayHeadOf(FAR, 1))).toBeTruthy();
    expect(strays()).toEqual([FAR]);
    expect(screen.queryByText('an order opened')).toBeNull();
    expect(address()).not.toContain('orders/');

    await search('');
    await waitFor(() => expect(screen.queryByText('Khách xa')).toBeNull());
  }, 30_000);

  it('from 768 each shape of a code finds it in the table, its day part alone too, and clearing leaves it out', async () => {
    atWidth('wide');
    drawn('/orders', { far: true });
    await screen.findByText(ord(16), {}, SLOW);
    for (const typed of [
      FAR_CODE,
      FAR_CODE.toLowerCase(),
      FAR_CODE.slice(3, 9),
      FAR_CODE.slice(0, 9),
    ]) {
      await search(typed);
      await waitFor(() => expect(numbers()).toEqual([FAR_CODE]), SLOW);
    }
    await search('');
    await waitFor(() => expect(numbers()).not.toContain(FAR_CODE));
  }, 30_000);

  it('a name, a phone, an old code, a day that is not real or a day to come ask for no far day and say no match', async () => {
    atWidth('wide');
    const { strays } = drawn('/orders', { far: true });
    await screen.findByText(ord(16), {}, SLOW);
    const future = dayCode(ORDER_NUMBERING, addDays(DEMO_TODAY, 5), 1);
    for (const typed of ['khach xa', '0900000000', 'DH-00042', '261332', future]) {
      await search(typed);
      expect(await screen.findByText(noMatchFor(typed))).toBeTruthy();
    }
    expect(strays()).toEqual([]);
  }, 30_000);

  it('while the far day is held back no “no match” is drawn, and the order is found once it is read', async () => {
    let release = () => {};
    const gate = new Promise<void>((done) => {
      release = done;
    });
    atWidth('wide');
    drawn('/orders', { far: true, gate });
    await screen.findByText(ord(16), {}, SLOW);
    await search(FAR_CODE);
    expect(screen.queryByText(noMatchFor(FAR_CODE))).toBeNull();
    expect(screen.getByLabelText(words.common.loading)).toBeTruthy();
    release();
    await waitFor(() => expect(numbers()).toEqual([FAR_CODE]), SLOW);
  }, 30_000);

  it('a walk-in buyer is marked beside the name in the table, and is found by that word', async () => {
    atWidth('wide');
    drawn('/orders', { placed: true });
    const cell = (await screen.findByText(WALK_IN, {}, SLOW)).closest('tr')!;
    expect(within(cell).getByText(words.orders.walkIn)).toBeTruthy();

    await search(words.orders.walkIn);
    await waitFor(() => expect(numbers()).toEqual([WALK_IN]));
  });

  it('on a phone a walk-in buyer is marked on the row’s grey line, and an order placed on another day than it was typed in says when', async () => {
    atWidth('phone');
    drawn('/orders', { placed: true });
    const walkIn = await screen.findByRole('link', rowOf(WALK_IN), SLOW);
    expect(walkIn.textContent).toContain(`${WALK_IN} · ${words.orders.walkIn}`);
    const placed = screen.getByRole('link', rowOf(PLACED));
    expect(placed.textContent).toContain(
      words.orders.orderedOnRow.replace('{{day}}', day(addDays(DEMO_TODAY, -1))),
    );
    expect(walkIn.textContent).not.toContain(words.orders.orderedOnRow.split('{{day}}')[0]);
  });
});
