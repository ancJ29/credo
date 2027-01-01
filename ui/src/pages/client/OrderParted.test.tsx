import { photoAddressRequestOf } from '@credo/shared';
import {
  DEMO_EMPLOYEES,
  DEMO_ORDERS,
  DEMO_PRODUCTS,
  DEMO_TODAY,
  DEMO_WALK_PROOF,
} from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link } from 'react-router';
import { beforeEach, describe, expect, it } from 'vitest';
import { changeCopy, openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

const vi = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const tung = DEMO_EMPLOYEES.find((one) => one.code === 'EMP-0005')!;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;
const line = draft.lines[0];
const unit = DEMO_PRODUCTS.find(({ id }) => id === line.productId)!.unit;
/** One person who can deliver, so that the window that gives the order holds her name already. */
const onlyTung = (spied: Spied, original: Api) =>
  changeCopy(spied, original, (data) => ({
    ...data,
    people: data.people.filter(({ employee }) => employee.code === tung.code),
  }));
const box = `${vi.orders.giveQuantity} · ${line.name}`;

/** An order of two, given by the phone's dialog and delivered by its driver, step by step. */
function story(width: 'phone' | 'wide' = 'phone', ownStatuses?: 'prepared') {
  atWidth(width);
  const drawn = openApp(`/orders/${draft.id}`, {
    as: LAN,
    language: 'vi',
    override: onlyTung,
    ownStatuses,
    // the dialog that gives the order is the subject, not what a company that sets nothing sees
    ...(ownStatuses === undefined ? { confirmed: true as const } : {}),
    beside: (
      <>
        <Link to="/orders">orders</Link>
        <Link to={`/orders/${draft.id}`}>the order</Link>
      </>
    ),
  });
  const { api, device } = drawn;
  const office = () => device.authId()!;
  const goTo = async (name: string) => await user.click(await screen.findByRole('link', { name }));
  /** The page read again, as a person comes back to it. */
  const reread = async () => {
    await goTo('orders');
    await goTo('the order');
  };
  const give = async (label: string, submit: string, quantity?: string) => {
    // a company that keeps stock confirms first, its draft's one press, and gives the order after
    if (ownStatuses !== undefined && api.confirmOrder.mock.calls.length === 0) {
      await user.click(await screen.findByRole('button', { name: vi.orders.confirmAlone }));
    }
    await user.click(await screen.findByRole('button', { name: label }));
    const dialog = within(await screen.findByRole('dialog'));
    if (quantity !== undefined) {
      const typed = await dialog.findByRole('textbox', { name: box });
      await user.clear(typed);
      await user.type(typed, quantity);
    }
    await user.click(dialog.getByRole('button', { name: submit }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  };
  /** The driver delivers the order's live delivery, as the driver. */
  const deliver = async (id: string) => {
    const was = office();
    device.setAuthId(`fake.session.${tung.id}`);
    try {
      const asked = await api.askPhotoAddress(id, photoAddressRequestOf(DEMO_WALK_PROOF));
      await api.putPhoto(asked.kind === 'address' ? asked.url : '', DEMO_WALK_PROOF);
      const read = await api.deliveriesCopy(DEMO_TODAY, '');
      if (!read.changed) throw new Error('a copy held at no version is sent');
      const held = read.data.records.find((one) => one.record.id === id)!;
      expect((await api.deliver(id, { version: held.v })).kind).toBe('done');
    } finally {
      device.setAuthId(was);
    }
  };
  const lastGive = async (call: 'sendOrder') => {
    const result = (await api[call].mock.results.at(-1)!.value) as Awaited<
      ReturnType<Api['sendOrder']>
    >;
    if (result.kind !== 'done' || !result.doc.request) throw new Error('the give was made');
    return { body: api[call].mock.calls.at(-1)![1], request: result.doc.request.record };
  };
  return { api, give, deliver, reread, lastGive };
}

/** On a phone a section under the goods is a closed fold: a press on its title opens it (left alone where it is open). */
const openFold = async (name: string) => {
  const press = await screen.findByRole('button', { name });
  if (press.getAttribute('aria-expanded') === 'false') await user.click(press);
};
/** The order's tabs: the information holds the delivery request, the products the lines. */

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('an order given in parts, on a phone', () => {
  it('part-give#3: gives 1 of 2, delivers it, gives the rest, delivers it, and the order is fulfilled', async () => {
    const { api, give, deliver, reread, lastGive } = story();

    // the box holds the whole line until a person types less; the part is sent as lines
    await give(vi.orders.confirm, vi.orders.confirmSubmit, '1');
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledOnce());
    const first = await lastGive('sendOrder');
    expect(first.body).toMatchObject({ lines: [{ productId: line.productId, quantity: 1 }] });
    expect(first.request.lines.map(({ quantity }) => quantity)).toEqual([1]);
    await deliver(first.request.id);

    // delivered, the order is still open: what was delivered is said on its line, and what is left is given again
    await reread();
    expect(await screen.findAllByText(`Đã giao 1/${line.quantity} ${unit}`)).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: vi.orders.sendAgain })).toBeNull();
    // between the parts the order lists the delivered part, a link to its delivery, and says the rest is not given: never that no request was made
    await openFold(vi.orders.sentTitle);
    expect(
      (
        await screen.findByRole('link', { name: new RegExp(`^${first.request.number}`) })
      ).getAttribute('href'),
    ).toBe(`/deliveries/${first.request.id}`);
    expect(screen.getAllByText(vi.orders.restNotGiven).length).toBeGreaterThan(0);
    expect(screen.queryByText(vi.orders.noRequest)).toBeNull();
    await give(vi.orders.giveRest, vi.orders.sendAgainSubmit);
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledTimes(2));
    const rest = await lastGive('sendOrder');
    expect(rest.body).not.toHaveProperty('lines');
    expect(rest.request.lines.map(({ quantity }) => quantity)).toEqual([line.quantity - 1]);
    expect(first.request.total! + rest.request.total!).toBe(draft.total);
    await deliver(rest.request.id);

    await reread();
    await waitFor(() =>
      expect(document.querySelector('[data-status]')?.textContent).toBe(vi.orders.state.fulfilled),
    );
    expect(screen.queryByRole('button', { name: vi.orders.giveRest })).toBeNull();
    await openFold(vi.orders.sentTitle);
    // both parts are listed, the rest says nothing more
    for (const part of [first.request, rest.request])
      expect(await screen.findByRole('link', { name: new RegExp(`^${part.number}`) })).toBeTruthy();
    expect(screen.queryByText(vi.orders.noRequest)).toBeNull();
    expect(screen.queryByText(vi.orders.restNotGiven)).toBeNull();
    expect(screen.queryByText(vi.orders.restCancelled)).toBeNull();
  });

  it('part-give#3: cancels the rest of an order with a part delivered: it keeps what was delivered and is done', async () => {
    const { api, give, deliver, reread, lastGive } = story();
    await give(vi.orders.confirm, vi.orders.confirmSubmit, '1');
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledOnce());
    const part = (await lastGive('sendOrder')).request;
    await deliver(part.id);
    await reread();
    await screen.findByRole('button', { name: vi.orders.giveRest });

    // in place of its cancel
    expect(screen.queryByRole('button', { name: vi.orders.cancelOrder })).toBeNull();
    await user.click(await screen.findByRole('button', { name: vi.orders.cancelRest }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: vi.orders.cancelRest }),
    );

    await waitFor(() => expect(api.cancelOrder).toHaveBeenCalledOnce());
    expect(api.cancelOrder.mock.calls[0][1].reason).toBeUndefined();
    await waitFor(() =>
      expect(document.querySelector('[data-status]')?.textContent).toBe(vi.orders.state.fulfilled),
    );
    // the delivered part stays reachable, and the order says the rest was cancelled, never that no request was made
    await openFold(vi.orders.sentTitle);
    expect((await screen.findAllByText(vi.orders.restCancelled)).length).toBeGreaterThan(0);
    // nothing is left to cancel
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: vi.orders.cancelRest })).toBeNull();
    expect(
      (await screen.findByRole('link', { name: new RegExp(`^${part.number}`) })).getAttribute(
        'href',
      ),
    ).toBe(`/deliveries/${part.id}`);
    expect(screen.queryByText(vi.orders.noRequest)).toBeNull();
  });

  it.each(['phone', 'wide'] as const)(
    'says the day planned for the rest, and no day once the rest is cancelled (%s)',
    async (width) => {
      const { api, give, deliver, reread, lastGive } = story(width);
      await give(vi.orders.confirm, vi.orders.confirmSubmit, '1');
      await waitFor(() => expect(api.sendOrder).toHaveBeenCalledOnce());
      await deliver((await lastGive('sendOrder')).request.id);
      await reread();
      await screen.findByRole('button', { name: vi.orders.giveRest });

      expect(screen.getByText(vi.orders.deliverOn)).toBeTruthy();

      await user.click(await screen.findByRole('button', { name: vi.orders.cancelRest }));
      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: vi.orders.cancelRest,
        }),
      );
      await waitFor(() => expect(screen.queryByText(vi.orders.deliverOn)).toBeNull());
    },
  );

  it('failed-back: while the rest’s goods are on their way back the order offers "Đã nhận lại hàng" and no cancel of the rest, which comes back once they are received', async () => {
    const { api, give, deliver, reread, lastGive } = story('phone', 'prepared');
    await give(vi.orders.confirm, vi.orders.confirmSubmit, '1');
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledOnce());
    await deliver((await lastGive('sendOrder')).request.id);
    await reread();
    await give(vi.orders.giveRest, vi.orders.sendAgainSubmit);
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledTimes(2));
    const rest = await lastGive('sendOrder');
    // the rest goes on its way, and its delivery is cancelled by the office: its goods are asked back
    const picked = await api.deliveriesCopy(DEMO_TODAY, '');
    if (!picked.changed) throw new Error('a copy held at no version is sent');
    const waiting = picked.data.records.find((one) => one.record.id === rest.request.id)!;
    await api.moveDeliveryStatus(rest.request.id, { version: waiting.v, status: 'left' });
    const read = await api.deliveriesCopy(DEMO_TODAY, '');
    if (!read.changed) throw new Error('a copy held at no version is sent');
    const delivery = read.data.records.find((one) => one.record.id === rest.request.id)!;
    expect((await api.cancelDelivery(rest.request.id, { version: delivery.v })).kind).toBe('done');
    await reread();
    await screen.findByRole('button', { name: vi.orders.receivedBack });
    // the row draws no cancel of the rest while its goods are on their way back
    expect(screen.queryByRole('button', { name: vi.orders.cancelRest })).toBeNull();
    await user.click(screen.getByRole('button', { name: vi.orders.receivedBack }));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: vi.orders.receivedBack })).toBeNull(),
    );
    await reread();
    expect(await screen.findByRole('button', { name: vi.orders.cancelRest })).toBeTruthy();
  });

  it('part-give#3: a quantity past the line’s rest says so and cannot be pressed; nothing sent', async () => {
    const { api } = story();
    await user.click(await screen.findByRole('button', { name: vi.orders.confirm }));
    const dialog = within(await screen.findByRole('dialog'));
    const typed = await dialog.findByRole('textbox', { name: box });
    await user.clear(typed);
    await user.type(typed, String(line.quantity + 1));

    expect(await dialog.findByText(vi.orders.quantityBad)).toBeTruthy();
    expect(
      dialog.getByRole('button', { name: vi.orders.confirmSubmit }).hasAttribute('disabled'),
    ).toBe(true);
    expect(api.sendOrder).not.toHaveBeenCalled();
  });
});

describe('an order given in parts, from 768', () => {
  it('part-give#3: gives a part from the dialog, gives the rest from its dialog, and the cancel is the rest’s', async () => {
    const { api, give, deliver, reread, lastGive } = story('wide');

    // the dialog's box holds the whole line; a part is typed over it
    await give(vi.orders.confirm, vi.orders.confirmSubmit, '1');
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledOnce());
    await deliver((await lastGive('sendOrder')).request.id);
    await reread();

    // the rest: its press is "Giao phần còn lại", its box holds what is left, and the cancel is the rest's
    expect(screen.queryByRole('button', { name: vi.orders.cancelOrder })).toBeNull();
    await user.click(await screen.findByRole('button', { name: vi.orders.giveRest }));
    const typed = await within(await screen.findByRole('dialog')).findByRole('textbox', {
      name: box,
    });
    expect((typed as HTMLInputElement).value).toBe(String(line.quantity - 1));
    await user.click(screen.getByRole('button', { name: vi.orders.sendAgainSubmit }));
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledTimes(2));
    expect((await lastGive('sendOrder')).body).not.toHaveProperty('lines');
  });

  it('part-give#3: cancels the rest from its row, asked once', async () => {
    const { api, give, deliver, reread, lastGive } = story('wide');
    await give(vi.orders.confirm, vi.orders.confirmSubmit, '1');
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledOnce());
    await deliver((await lastGive('sendOrder')).request.id);
    await reread();

    await user.click(await screen.findByRole('button', { name: vi.orders.cancelRest }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: vi.orders.cancelRest }),
    );
    await waitFor(() => expect(api.cancelOrder).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(document.querySelector('[data-status]')?.textContent).toBe(vi.orders.state.fulfilled),
    );
    // nothing is left to cancel
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: vi.orders.cancelRest })).toBeNull();
  });

  it('part-goods#2: a company that keeps stock is offered the boxes of a part, and gives one', async () => {
    const { api, give, lastGive } = story('wide', 'prepared');
    await give(vi.orders.confirm, vi.orders.confirmSubmit, '1');
    await waitFor(() => expect(api.sendOrder).toHaveBeenCalledOnce());
    expect((await lastGive('sendOrder')).body).toMatchObject({
      lines: [{ productId: line.productId, quantity: 1 }],
    });
  });
});
