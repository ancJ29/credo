import {
  DEMO_NEXT_REQUEST_NUMBER,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
} from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { changeCopy, openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
/** What a confirm with nobody chosen says: the step the order reached, in the company's word. */
const reached = (word: string) => words.orders.done.confirmedAlone.replace('{{step}}', word);
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const product = DEMO_PRODUCTS.find(({ id }) => id === draft.lines[0].productId)!;
/** One person who can deliver, so that the window that gives the order holds her name already. */
const onlyTung = (spied: Spied, original: Api) =>
  changeCopy(spied, original, (data) => ({
    ...data,
    people: data.people.filter(({ employee }) => employee.code === 'EMP-0005'),
  }));
const figures = async (api: Api) => {
  const { hand, held } = await api.getStock(product.id);
  return [hand / 1000, held / 1000];
};

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('a company that confirms first, on a phone', () => {
  it('confirm-first#5: confirms a draft with one press, sets its goods aside, says no one is chosen, gives it later, and the driver’s press and delivery end it', async () => {
    atWidth('phone');
    const drawn = openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: onlyTung,
    });
    const quantity = draft.lines[0].quantity;
    // the warehouse holds 10 of the product
    const stock = await drawn.api.getStock(product.id);
    await drawn.api.countStock(product.id, { counted: 10_000, version: stock.version });

    // a draft offers the one press, never the driver and the day
    expect(screen.queryByRole('button', { name: words.orders.confirm })).toBeNull();
    await user.click(await screen.findByRole('button', { name: words.orders.confirmAlone }));
    expect(await screen.findByText(reached('Chờ kho'))).toBeTruthy();
    expect(Object.keys(drawn.api.confirmOrder.mock.calls[0][1])).toEqual(['version']);
    expect(screen.getAllByText('Chờ kho').length).toBeGreaterThan(0);
    // a phone says nothing of a delivery note not made
    expect(screen.queryByText(words.orders.noRequest)).toBeNull();
    expect(await figures(drawn.api)).toEqual([10, quantity]);

    // the warehouse prepares it: the goods stay set aside
    await user.click(await screen.findByRole('button', { name: 'Chuyển sang Đã soạn hàng' }));
    await waitFor(() => expect(screen.getAllByText('Đã soạn hàng').length).toBeGreaterThan(0));
    expect(await figures(drawn.api)).toEqual([10, quantity]);
    // what the confirm said is not said of the order the next step left
    expect(screen.queryByText(reached('Chờ kho'))).toBeNull();

    // then it is given to a driver and a day; its status stays "Đã soạn hàng"
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: words.orders.confirmSubmit }));
    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // a first give says the note was made, never "again"
    // one sentence, the note's number in it a link
    expect(screen.getAllByRole('status').map((one) => one.textContent)).toContain(
      words.orders.done.given.replace('{{number}}', DEMO_NEXT_REQUEST_NUMBER),
    );
    expect(screen.getAllByText('Đã soạn hàng').length).toBeGreaterThan(0);
    expect(await figures(drawn.api)).toEqual([10, quantity]);

    // the driver takes it: the goods leave the warehouse
    const sent = (await drawn.api.sendOrder.mock.results[0].value) as Awaited<
      ReturnType<Api['sendOrder']>
    >;
    if (sent.kind !== 'done' || !sent.doc.request) throw new Error('the send was made');
    const taken = await drawn.api.moveDeliveryStatus(sent.doc.request.record.id, {
      version: sent.doc.request.v,
      status: 'left',
    });
    expect(taken.kind).toBe('done');
    expect(await figures(drawn.api)).toEqual([10 - quantity, 0]);
  });
});

describe('an order held with no delivery says how long', () => {
  it('confirm-first#4: reads "Giữ 3 ngày" on its rows and its page once its goods have been held three days', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      ownStatuses: 'warehouse',
      today: '2026-11-07',
      override: onlyTung,
    });
    await user.click(await screen.findByRole('button', { name: words.orders.confirmAlone }));
    await screen.findByText(reached('Chờ kho'));
    // confirmed on the data set's day: held 3 days on the 7th, and not on the 6th
    expect(await screen.findByText(words.orders.heldDays.replace('{{count}}', '3'))).toBeTruthy();
  });
});

describe('a company that confirms first, from 768', () => {
  it('confirm-first#5: holds the confirm until what was changed is saved, and asks no driver or day', async () => {
    atWidth('wide');
    openApp(`/orders/${draft.id}`, {
      as: LAN,
      language: 'vi',
      ownStatuses: 'warehouse',
      override: onlyTung,
    });
    const confirm = async () =>
      (await screen.findAllByRole('button', { name: words.orders.confirmAlone })).at(-1)!;
    expect((await confirm()).hasAttribute('disabled')).toBe(false);
    expect(screen.queryByRole('combobox', { name: words.orders.driver })).toBeNull();

    await user.click(
      await screen.findByRole('button', {
        name: words.orders.removeLine.replace('{{name}}', draft.lines[0].name),
      }),
    );

    expect((await confirm()).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(words.orders.saveFirst)).toBeTruthy();
  });
});

describe('a company that sets nothing, from 768', () => {
  it('confirm-first#6: confirms a draft with its one press, which reads “Chốt đơn”, and gives it with “Giao đơn này”, a driver and a day', async () => {
    atWidth('wide');
    const drawn = openApp(`/orders/${draft.id}`, { as: LAN, language: 'vi', override: onlyTung });
    const status = () => document.querySelector('[data-status]')?.textContent;

    // the draft's one press confirms at once, asking neither a driver nor a day
    await user.click(await screen.findByRole('button', { name: 'Chốt đơn' }));
    expect(await screen.findByText(reached('Mới'))).toBeTruthy();
    expect(Object.keys(drawn.api.confirmOrder.mock.calls[0][1])).toEqual(['version']);
    await waitFor(() => expect(status()).toBe('Mới'));
    expect(screen.queryByRole('combobox', { name: words.orders.driver })).toBeNull();

    // "Giao đơn này" then opens the one dialog, her name held in the box
    await user.click(await screen.findByRole('button', { name: words.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(
      (await dialog.findByRole<HTMLInputElement>('combobox', { name: words.orders.driver })).value,
    ).toBe('Võ Thanh Tùng');
    await user.click(dialog.getByRole('button', { name: words.orders.confirmSubmit }));

    await waitFor(() => expect(drawn.api.sendOrder).toHaveBeenCalledOnce());
    expect(Object.keys(drawn.api.sendOrder.mock.calls[0][1])).toEqual(
      expect.arrayContaining(['driverId', 'day', 'version']),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
