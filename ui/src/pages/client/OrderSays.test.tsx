import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { addDays, type Order } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { holdOrders } from '../../../tests/orders';
import { atWidth, hideByWidthNow, type Width } from '../../../tests/width';
import { shownDay } from '../../day';
import { DICTIONARIES } from '../../i18n';
import type { Api } from '../../api';

/* The order's page and its quick view say the same of one order, but for what differs on purpose: a list's row alone
 * says "Quá hạn" in every company, and the planned day is the page's field and the quick view's sentence. */

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';

const base = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const sent = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'confirmed' && one.request && !one.urgent,
)!;
const live = sent.request!;
/** A day past the live delivery's own, its order still inside the list's days. */
const AFTER = addDays(live.day, 1);
const EARLY = '2026-01-05';
const LATER = '2026-01-10';
const lost = { number: live.number, day: EARLY };
const { deliverOn: _, ...dayless } = { ...base, request: null };
const confirmed = { ...dayless, state: 'confirmed' as const };

const LATE = words.orders.late;
const URGENT = words.orders.urgent;
/** Goods held since 31/10, four days before the data set's today. */
const HELD = words.orders.heldDays.replace('{{count}}', '4');
const UNPAID = words.payments.state.unpaid;
const MARKS = [LATE, URGENT, HELD, UNPAID];

/** What is said with `owedLate` off and on: the day in the page's field (`null`: no field), the planned day in the
 * quick view's sentence (`null`: none), and the marks of both. */
type Said = { page: string | null; sheet: string | null; marks: string[] };
const none = words.orders.deliverOnNone;
const day = (value: string) => shownDay(value, 'vi');
type Case = { name: string; order: Order; today?: string; off: Said; on: Said };
const CASES: Case[] = [
  {
    name: 'a draft with a planned day',
    order: { ...dayless, deliverOn: EARLY },
    off: { page: day(EARLY), sheet: day(EARLY), marks: [] },
    on: { page: day(EARLY), sheet: day(EARLY), marks: [] },
  },
  {
    name: 'a draft with no day: the page says not chosen, the quick view nothing',
    order: dayless,
    off: { page: none, sheet: null, marks: [] },
    on: { page: none, sheet: null, marks: [] },
  },
  {
    name: 'a confirmed order whose note was lost',
    order: { ...confirmed, deliverOn: LATER, dropped: lost },
    off: { page: day(LATER), sheet: day(LATER), marks: [UNPAID] },
    on: { page: day(EARLY), sheet: day(EARLY), marks: [LATE, UNPAID] },
  },
  {
    name: 'an urgent order, its goods held four days, its day passed',
    order: {
      ...confirmed,
      deliverOn: EARLY,
      urgent: true,
      goods: 'held',
      confirmedOn: '2026-10-31',
    },
    off: { page: day(EARLY), sheet: day(EARLY), marks: [URGENT, HELD, UNPAID] },
    on: { page: day(EARLY), sheet: day(EARLY), marks: [LATE, URGENT, HELD, UNPAID] },
  },
  {
    name: 'an order with a live delivery whose day passed: the quick view says it in the note’s sentence',
    order: { ...sent, deliverOn: LATER },
    today: AFTER,
    off: { page: day(live.day), sheet: null, marks: [UNPAID] },
    on: { page: day(live.day), sheet: null, marks: [LATE, UNPAID] },
  },
  {
    name: 'an order with a carrier and no tracking code',
    order: { ...confirmed, deliverOn: EARLY, outside: { how: 'carrier', carrier: 'Viettel Post' } },
    off: { page: null, sheet: null, marks: [UNPAID] },
    on: { page: null, sheet: null, marks: [UNPAID] },
  },
  {
    name: 'a cancelled order with a planned day',
    order: { ...dayless, state: 'cancelled', deliverOn: EARLY },
    off: { page: null, sheet: null, marks: [] },
    on: { page: null, sheet: null, marks: [] },
  },
];

const listing = (order: Order, owedLate: boolean) => (spied: Spied, original: Api) => {
  holdOrders(spied, [order]);
  spied.getConfig.mockImplementation(async () => {
    const doc = await original.getConfig();
    return { ...doc, config: { ...doc.config, owedLate } };
  });
};

/** The marks drawn inside `scope`, each once, in the order they stand. */
const marksIn = (scope: HTMLElement) =>
  MARKS.flatMap((mark) => {
    const first = within(scope).queryAllByText(mark)[0];
    return first ? [{ mark, first }] : [];
  })
    .sort((a, b) =>
      a.first.compareDocumentPosition(b.first) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    )
    .map(({ mark }) => mark);

/** The value in the page's day field: the field is its label and its value. */
const pageDay = (main: HTMLElement) => {
  const label = within(main).queryByText(words.orders.deliverOn);
  return label && label.parentElement!.textContent.slice(label.textContent.length);
};

beforeEach(hideByWidthNow);

describe.each([false, true])('what is said of an order, owedLate %s', (owedLate) => {
  it.each(CASES)(
    'the quick view: $name',
    async ({ order, today, off, on }) => {
      const said = owedLate ? on : off;
      openApp('/orders', { as: LAN, language: 'vi', today, override: listing(order, owedLate) });
      await user.click(await screen.findByRole('link', { name: order.number }));
      const title = words.orders.orderTitle.replace('{{number}}', order.number);
      const sheet = await screen.findByRole('dialog', { name: title });

      await waitFor(() => expect(marksIn(sheet)).toEqual(said.marks));
      const planned = within(sheet).queryByText((text) =>
        text.startsWith(`${words.orders.deliverOn}: `),
      );
      expect(planned?.textContent ?? null).toBe(
        said.sheet && `${words.orders.deliverOn}: ${said.sheet}`,
      );
    },
    30_000,
  );

  it.each((['wide', 'phone'] as Width[]).flatMap((width) => CASES.map((c) => ({ ...c, width }))))(
    'the page, $width: $name',
    async ({ order, today, off, on, width }) => {
      const said = owedLate ? on : off;
      atWidth(width);
      openApp(`/orders/${order.id}`, {
        as: LAN,
        language: 'vi',
        today,
        // whoever may only read: a draft is then read, not open as its form
        override: (spied, original) => {
          listing(order, owedLate)(spied, original);
          spied.me.mockResolvedValue({
            user: { name: 'Xem', root: false, permissions: { 'orders.canView': true } },
          });
        },
      });
      const main = await screen.findByRole('main');
      // the customer's name is drawn once the order is read
      await waitFor(() =>
        expect(within(main).getAllByText(order.customer.name).length).toBeGreaterThan(0),
      );

      await waitFor(() => expect(marksIn(main)).toEqual(said.marks));
      expect(pageDay(main)).toBe(said.page);
    },
    30_000,
  );
});
