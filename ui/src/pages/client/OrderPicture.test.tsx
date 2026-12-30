import { addDays, type OrderDoc } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { named } from '../../../tests/choose';
import { changeRequests } from '../../../tests/deliveries';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { typeDay } from '../../../tests/typeDay';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const sent = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'confirmed' && one.request !== null,
)!;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const titleOf = (number: string) => words.orders.orderTitle.replace('{{number}}', number);
const heading = (number: string) =>
  screen.findByRole('heading', { level: 2, name: titleOf(number) });

/** The order with this id read as `change` makes it. */
const as =
  (id: string, change: (record: OrderDoc['record']) => OrderDoc['record']) =>
  (spied: Spied, original: Parameters<typeof changeOrders>[1]) =>
    changeOrders(spied, original, (doc) =>
      doc.record.id === id ? { ...doc, record: change(doc.record) } : doc,
    );
const open = (id: string, override?: ReturnType<typeof as>) =>
  openApp(`/orders/${id}`, { as: 'EMP-0001', language: 'vi', override });

beforeEach(hideByWidthNow);

describe('an order’s page says nothing where no step is left', () => {
  it.each([
    ['cancelled', as(sent.id, (record) => ({ ...record, state: 'cancelled', request: null }))],
    ['sent to a driver', undefined],
  ])('draws no note for an order %s', async (_, override) => {
    atWidth('wide');
    open(sent.id, override);
    await heading(sent.number);
    // from 768 the facts stand in one card and the tabs start at the goods
    await screen.findByRole('tab', { name: words.orders.lines });

    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('the goods of a draft below 1200', () => {
  const headed = async () =>
    (await screen.findAllByRole('columnheader')).map((one) => one.textContent);

  it('stand the unit with the quantity, with no column of its own, on a tablet', async () => {
    atWidth('rows');
    open(draft.id);
    await heading(draft.number);

    expect(await headed()).not.toContain(words.orders.unit);
    const { quantity, unit } = draft.lines[0];
    expect(screen.getAllByRole('cell', { name: `${quantity} ${unit}` }).length).toBeGreaterThan(0);
  });

  it('keep the unit’s column from 1200', async () => {
    atWidth('wide');
    open(draft.id);
    await heading(draft.number);

    expect(await headed()).toContain(words.orders.unit);
  });
});

describe('an order’s delivery block', () => {
  const block = () => screen.queryByRole('button', { name: words.orders.sentTitle });
  /** The words a folded row says under its title. */
  const lineOf = (press: HTMLElement) =>
    document.getElementById(press.getAttribute('aria-describedby')!)?.textContent;
  const drawn = async (id: string, override?: ReturnType<typeof as>) => {
    atWidth('phone');
    open(id, override);
    await screen.findByRole('tabpanel');
  };
  const cancelled = (reason?: string) =>
    as(sent.id, (record) => ({
      ...record,
      state: 'cancelled',
      request: null,
      ...(reason === undefined ? {} : { cancelReason: reason }),
    }));

  it('is not drawn on a draft', async () => {
    await drawn(draft.id);

    expect(block()).toBeNull();
  });

  it('is not drawn on a cancelled order that never had a note and has no reason to say', async () => {
    await drawn(sent.id, cancelled());

    expect(block()).toBeNull();
  });

  it('is not drawn on a cancelled order that has a reason, which stands under the head at once', async () => {
    await drawn(sent.id, cancelled('Khách đổi ý'));

    expect(block()).toBeNull();
    expect(
      await screen.findByText(words.orders.cancelledWhy.replace('{{reason}}', 'Khách đổi ý')),
    ).toBeTruthy();
  });

  it('says that no note is made under its name, no fold, for a confirmed order with none', async () => {
    await drawn(
      sent.id,
      as(sent.id, (record) => ({ ...record, request: null, confirmedOn: DEMO_TODAY })),
    );

    expect(block()).toBeNull();
    const fields = screen.getAllByText(words.orders.sentTitle).map((one) => one.parentElement!);
    expect(fields.some((field) => field.textContent.includes(words.orders.noRequest))).toBe(true);
  });

  it('keeps the driver and the day on the folded line of a sent order', async () => {
    await drawn(sent.id);

    expect(lineOf(block()!)).toContain(sent.request!.driver.name);
  });
});

describe('the window that moves the delivery’s day', () => {
  /** The pencil beside the delivery's day, in view at every width. */
  const pressPencil = async () => {
    await user.click(await screen.findByRole('button', { name: words.orders.moveDay }));
  };
  it.each(['wide', 'phone'] as const)(
    'holds the one box, with no heading of its own, its calendar shut until a press (%s)',
    async (width) => {
      atWidth(width);
      open(sent.id);
      await heading(sent.number);
      await pressPencil();
      const window_ = within(await screen.findByRole('dialog', { name: words.orders.moveDay }));
      const box = await window_.findByLabelText(new RegExp(`^${words.orders.moveDayLabel}`));

      expect(window_.queryByRole('heading', { level: 3 })).toBeNull();
      expect(window_.getAllByText(words.orders.moveDay)).toHaveLength(1);
      // the window's focus settles a moment after it opens
      await waitFor(() => expect(document.activeElement).not.toBe(document.body));
      expect(document.activeElement).not.toBe(box);
      expect(screen.queryByRole('table', { name: /./ })).toBeNull();
      expect(document.querySelector('.mantine-DateInput-calendarHeader')).toBeNull();
      const sheet = () => screen.queryByRole('dialog', { name: named(words.orders.moveDayLabel) });
      expect(sheet()).toBeNull();

      // from 768 the box's own calendar; on a phone the days' sheet, which "Ngày khác" opens
      expect(box.contains(document.activeElement)).toBe(false);
      await user.click(
        width === 'wide'
          ? box
          : within(box).getByRole('button', { name: words.fields.dayOther }),
      );
      if (width === 'wide')
        expect(document.querySelector('.mantine-DateInput-calendarHeader')).not.toBeNull();
      else expect(sheet()).not.toBeNull();
    },
  );

  it('moves the day at Enter in the box, as at its press', async () => {
    atWidth('wide');
    const { api } = open(sent.id);
    await heading(sent.number);
    await pressPencil();
    const box = await screen.findByLabelText<HTMLInputElement>(
      new RegExp(`^${words.orders.moveDayLabel}`),
    );

    // the day it has now: Enter asks nothing
    await user.type(box, '{Enter}');
    expect(api.moveDelivery).not.toHaveBeenCalled();
    typeDay(box, addDays(sent.request!.day, 2));
    // a key that is not Enter, and Enter anywhere but in the box (the press answers its own), ask nothing
    fireEvent.keyDown(box, { key: 'Tab' });
    fireEvent.keyDown(screen.getByRole('button', { name: words.parts.save }), {
      key: 'Enter',
    });
    expect(api.moveDelivery).not.toHaveBeenCalled();
    await user.type(box, '{Enter}');

    await waitFor(() => expect(api.moveDelivery).toHaveBeenCalledOnce());
    expect(api.moveDelivery.mock.calls[0][1].day).toBe(addDays(sent.request!.day, 2));
  });
});

describe('the customer’s card of an order’s head', () => {
  it('reads the phone the one way every screen does', async () => {
    atWidth('wide');
    const extra = { phone: '0908 220 006' };
    // the card draws the live delivery's copy of the customer: both copies hold the number as typed
    openApp(`/orders/${sent.id}`, {
      as: 'EMP-0001',
      language: 'vi',
      override: (spied, original) => {
        changeRequests(spied, original, (one) => ({
          ...one,
          customer: { ...one.customer, extra },
        }));
        as(sent.id, (record) => ({ ...record, customer: { ...record.customer, extra } }))(
          spied,
          original,
        );
      },
    });
    await heading(sent.number);

    expect(await screen.findByText('0908-220-006')).toBeTruthy();
    expect(screen.queryByText('0908 220 006')).toBeNull();
  });
});
