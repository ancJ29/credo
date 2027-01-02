import { flowOfLine, newFiledId, shownStatusOf } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY, demoId } from '@credo/shared/demo';
import { demoKindOf } from '@credo/shared/demo-kinds';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import { beforeEach, describe, expect, it } from 'vitest';
import { byRoot, openApp, saves } from '../../../tests/open';
import { changeOrders, orderAt } from '../../../tests/orders';
import { pressMenuAct } from '../../../tests/orderMenu';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';
import { newId } from '../../ids';
import { keepsOrder, orderCriteriaOf } from '../../orderFilter';
import { orderStatusChoices } from '../../parts/orderFilters';
import { unhurried } from '../../../tests/taps';

// An order that goes by a shop's own names, given from one step alone, its rest sent back to a side step: the sportswear
// shop's line, read as any company's.

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LINE = demoKindOf('sportswear')!.flow!.line;
// a line as a company saved it before a step's question went
const STORED: typeof LINE = {
  ...LINE,
  confirmed: { ...LINE.confirmed!, ask: { vi: 'Có hàng cho đơn này không?', en: 'Goods?' } },
};
const unsent = DEMO_ORDERS.find(
  (one) =>
    one.state === 'confirmed' &&
    one.request === null &&
    one.outside === undefined &&
    one.dropped === undefined &&
    one.delivered === undefined,
)!;

const badges = () =>
  [...document.querySelectorAll('[data-status]')]
    .filter((one) => !one.closest('[data-part="record-facts"]'))
    .map((one) => one.textContent);
const row = async () =>
  within(await screen.findByRole('group', { name: words.orders.statusMoves }));
const press = async (name: string) => await user.click((await row()).getByRole('button', { name }));
const offered = async (name: string) => (await row()).queryByRole('button', { name });
/** Every product ticked in the count's window, the first lowered by one where `short`, and the count confirmed. */
async function confirmCount(short = false) {
  const dialog = within(await screen.findByRole('dialog'));
  if (short) {
    const box = dialog.getAllByRole<HTMLInputElement>('textbox')[0];
    const ordered = Number(box.value);
    await user.clear(box);
    await user.type(box, String(ordered - 1));
  }
  for (const tick of dialog.getAllByRole<HTMLInputElement>('checkbox')) {
    if (!tick.checked) await user.click(tick);
  }
  await user.click(dialog.getByRole('button', { name: /^Xác nhận/u }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}
const countAll = async () => {
  await press(words.orders.count);
  await confirmCount();
};

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('an order page under a line that gives from one step', () => {
  it.each(['phone', 'wide'] as const)(
    'reads a stored line that still asks a question, and draws none on a %s',
    async (width) => {
      atWidth(width);
      openApp(`/orders/${unsent.id}`, { language: 'vi', override: saves(STORED) });

      await waitFor(() => expect(badges()).toEqual(['Chờ kiểm hàng']));
      expect(await offered('Có hàng')).toBeTruthy();
      expect(screen.queryByText(STORED.confirmed!.ask!.vi)).toBeNull();
    },
  );

  it('offers the two answers, and no give until the goods are packed', async () => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, { language: 'vi', override: saves(LINE) });

    await waitFor(() => expect(badges()).toEqual(['Chờ kiểm hàng']));
    const answers = (await row()).getAllByRole('button');
    expect(
      answers.slice(0, 2).map((one) => [one.textContent, one.getAttribute('data-look')]),
    ).toEqual([
      ['Chờ hàng', 'outline'],
      ['Có hàng', 'filled'],
    ]);
    expect(await offered(words.orders.sendAgain)).toBeNull();
    expect(await offered(words.orders.outside)).toBeNull();

    await press('Chờ hàng');
    await waitFor(() => expect(badges()).toEqual(['Chờ hàng']));

    await press('Có hàng');
    await waitFor(() => expect(badges()).toEqual(['Có hàng, chưa kiểm']));
    await countAll();
    await waitFor(() => expect(badges()).toEqual(['Chờ đóng gói']));
    expect(await offered(words.orders.sendAgain)).toBeNull();
    await press('Đã đóng gói xong');
    await waitFor(() => expect(badges()).toEqual(['Sẵn sàng giao']));
    // the data set's order reads as one given before: its give says "Giao lại"
    expect((await offered(words.orders.sendAgain))!.getAttribute('data-meaning')).toBe('main');
  });

  it('counts the goods found, and again from the step of a shortage', async () => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, { language: 'vi', override: saves(LINE) });
    await waitFor(() => expect(badges()).toEqual(['Chờ kiểm hàng']));

    await press('Có hàng');
    await waitFor(() => expect(badges()).toEqual(['Có hàng, chưa kiểm']));
    expect(await offered('Thiếu hàng')).toBeNull();
    expect(await offered('Đã kiểm đủ')).toBeNull();

    await press(words.orders.count);
    await confirmCount(true);
    await waitFor(() => expect(badges()).toEqual(['Thiếu hàng']));
    expect(await offered('Đã kiểm đủ')).toBeNull();
    expect(await offered('Có hàng')).toBeNull();
    const filter = orderStatusChoices(flowOfLine(LINE), (key) => key, i18next.t, false);
    expect(filter.map(({ value }) => value)).toContain('short');

    await pressMenuAct(user, words.orders.countAgain);
    const box = within(await screen.findByRole('dialog')).getAllByRole<HTMLInputElement>(
      'textbox',
    )[0];
    await user.clear(box);
    await user.type(box, String(unsent.lines[0].quantity));
    await confirmCount();
    await waitFor(() => expect(badges()).toEqual(['Chờ đóng gói']));
  });

  it('fills the give, and no way past it, where a step follows the one orders are given from', async () => {
    atWidth('phone');
    const steps = [...LINE.steps, { key: 'labelled', word: { vi: 'Đã dán', en: 'Labelled' } }];
    openApp(`/orders/${unsent.id}`, { language: 'vi', override: saves({ ...LINE, steps }) });
    await waitFor(() => expect(badges()).toEqual(['Chờ kiểm hàng']));

    await press('Có hàng');
    await countAll();
    await press('Đã đóng gói xong');
    await waitFor(() => expect(badges()).toEqual(['Sẵn sàng giao']));
    expect((await offered(words.orders.sendAgain))!.getAttribute('data-meaning')).toBe('main');
    const past = words.orders.nextTo.replace('{{status}}', 'Đã dán');
    // the foot holds the give and "Giao ngoài", the first two of the row; the step after them is "⋯"'s
    expect(await offered(past)).toBeNull();
    await user.click(screen.getByRole('button', { name: words.person.moreActs }));
    const menu = within(await screen.findByRole('dialog'));
    expect(menu.getByRole('button', { name: past })).toBeTruthy();
  });

  it('says an order delivered in part reads so, with the step of the rest beside it', async () => {
    atWidth('phone');
    openApp(`/orders/${unsent.id}`, {
      language: 'vi',
      override: (spied, original, device) => {
        saves(LINE)(spied, original, device);
        changeOrders(spied, original, (doc) => ({
          ...doc,
          record: {
            ...doc.record,
            status: 'awaited',
            delivered: [
              {
                id: newFiledId('deliveries', DEMO_TODAY, newId()),
                number: 'GH-1',
                day: DEMO_TODAY,
                lines: doc.record.lines.slice(0, 1),
              },
            ],
          },
        }));
      },
    });

    await waitFor(() => expect(badges()).toEqual(['Giao 1 phần']));
    expect(screen.getByText(words.orders.restAt.replace('{{step}}', 'Chờ hàng'))).toBeTruthy();
    expect((await offered('Có hàng'))!.getAttribute('data-look')).toBe('filled');
  });

  it('names the state’s own word for a rest gone to a confirm the company never named, on a computer too', async () => {
    atWidth('wide');
    openApp(`/orders/${unsent.id}`, {
      language: 'vi',
      override: (spied, original, device) => {
        saves({ steps: [], parted: LINE.parted! })(spied, original, device);
        changeOrders(spied, original, (doc) => ({
          ...doc,
          record: {
            ...doc.record,
            delivered: [
              {
                id: newFiledId('deliveries', DEMO_TODAY, newId()),
                number: 'GH-1',
                day: DEMO_TODAY,
                lines: doc.record.lines.slice(0, 1),
              },
            ],
          },
        }));
      },
    });

    await waitFor(() => expect(badges()).toEqual(['Giao 1 phần']));
    expect(
      screen.getByText(words.orders.restAt.replace('{{step}}', words.orders.state.confirmed)),
    ).toBeTruthy();
  });

  it('keeps on the order, at the give, where what is left goes', async () => {
    const drawn = openApp(`/orders/${unsent.id}`, {
      language: 'vi',
      override: saves({ steps: LINE.steps, rest: 'awaited' }),
    });
    await screen.findByRole('group', { name: words.orders.statusMoves });

    const reply = await byRoot(drawn.device, async () => {
      const read = await orderAt(drawn.api, unsent.day, unsent.id);
      return await drawn.api.sendOrder(unsent.id, {
        id: newFiledId('deliveries', DEMO_TODAY, newId()),
        version: read.v,
        driverId: DEMO_DELIVERIES[0].driver.id,
        day: DEMO_TODAY,
      });
    });

    expect(reply.kind === 'done' && reply.doc.record.request?.after).toBe('awaited');
  });

  it('is refused the give by the server it stands on, from any other step', async () => {
    const drawn = openApp(`/orders/${unsent.id}`, { language: 'vi', override: saves(LINE) });
    await waitFor(() => expect(badges()).toEqual(['Chờ kiểm hàng']));
    const read = await byRoot(drawn.device, () => orderAt(drawn.api, unsent.day, unsent.id));

    const reply = await byRoot(drawn.device, async () => {
      const send = drawn.api.sendOrder(unsent.id, {
        id: newFiledId('deliveries', DEMO_TODAY, newId()),
        version: read.v,
        driverId: demoId(1),
        day: DEMO_TODAY,
      });
      const counter = drawn.api.sendOrderOutside(unsent.id, {
        version: read.v,
        outside: { how: 'counter' },
      });
      return await Promise.all([send, counter]);
    });

    expect(reply.map((one) => one.kind)).toEqual(['conflict', 'conflict']);
  });
});

describe('the list’s filter under such a line', () => {
  const flow = flowOfLine(LINE);
  const part = {
    ...unsent,
    status: 'prepared',
    delivered: [{ id: 'd', number: 'GH-1', day: DEMO_TODAY, lines: unsent.lines }],
  };
  const criteria = (status: string) => ({
    ...orderCriteriaOf(new URLSearchParams()),
    status: [status],
  });

  it('keeps an order delivered in part under that reading alone', () => {
    expect(shownStatusOf(flow, part)).toBe('parted');
    expect(keepsOrder(part, criteria('parted'), flow, DEMO_TODAY)).toBe(true);
    expect(keepsOrder(part, criteria('prepared'), flow, DEMO_TODAY)).toBe(false);
  });

  it('offers it as a choice, before the ends, for a company that names it alone', () => {
    const t = i18next.getFixedT('vi');
    const values = (line: typeof LINE) =>
      orderStatusChoices(flowOfLine(line), (key) => key, t, false).map(({ value }) => value);

    expect(values(LINE)).toContain('parted');
    expect(values(LINE).indexOf('parted')).toBe(values(LINE).indexOf('fulfilled') - 1);
    expect(values({ ...LINE, parted: undefined })).not.toContain('parted');
  });
});
