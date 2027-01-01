import { madeOn, type OrderDoc } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { changeOrders } from '../../../tests/orders';
import { atWidth } from '../../../tests/width';
import { ApiError, type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

// a test presses faster than a hand: a foot's or a bar's second tap is held off
beforeEach(unhurried);

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const OFFICE = 'EMP-0001';
const mine = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;
const { order } = mine;
const heading = (number: string) =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', number),
  });

/** The order's goods are asked back: its copy says it, as the flow leaves an order whose delivery was cancelled. */
const returning = (spied: Spied, original: Api) =>
  changeOrders(spied, original, (doc) =>
    doc.record.id === order.id
      ? { ...doc, record: { ...doc.record, request: null, goods: 'out', returning: true } }
      : doc,
  );
const received = (doc: OrderDoc): OrderDoc => {
  const { returning: _gone, ...record } = doc.record;
  return { ...doc, record };
};

describe('a driver says a delivery could not be made', () => {
  it.each(['phone', 'wide'] as const)(
    'at %s: asks why, then sends the reason, and the page says it was not delivered',
    async (width) => {
      atWidth(width);
      const drawn = openApp(`/my-deliveries/${mine.id}`, { as: TUNG, language: 'vi' });
      // the press that says it was not delivered opens the reasons, on a phone and wide alike
      await user.click(await screen.findByRole('button', { name: words.myDeliveries.fail }));
      expect(drawn.api.failDelivery).not.toHaveBeenCalled();
      await user.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
      await user.click(screen.getByRole('button', { name: words.myDeliveries.failMain }));

      await waitFor(() => expect(drawn.api.failDelivery).toHaveBeenCalledOnce());
      const [at, body] = drawn.api.failDelivery.mock.calls[0];
      expect([at, body.reason, body.version.length > 0]).toEqual([
        mine.id,
        words.orders.reasonAway,
        true,
      ]);
      // the page says it was cancelled, with the reason, in the driver's own banner
      expect(
        await screen.findByText(
          words.orders.cancelledWhy.replace('{{reason}}', words.orders.reasonAway),
        ),
      ).toBeTruthy();
      expect(screen.queryByRole('button', { name: words.myDeliveries.fail })).toBeNull();
      // the goods to bring back stay on the page
      expect(screen.getByRole('heading', { name: words.myDeliveries.goods })).toBeTruthy();
      expect(screen.getByText(mine.lines[0].name)).toBeTruthy();
    },
  );

  it('says so where it could not be sent, and shows their newer delivery where it moved', async () => {
    const drawn = openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      language: 'vi',
      cue: 'failDelivery:503',
    });
    await user.click(await screen.findByRole('button', { name: words.myDeliveries.fail }));
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await user.click(screen.getByRole('button', { name: words.myDeliveries.failMain }));
    expect((await screen.findByRole('alert')).textContent).toBe(words.myDeliveries.failFailed);
    drawn.unmount();

    const moved = openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      language: 'vi',
      override: (spied, original) =>
        spied.failDelivery.mockImplementation(async (id) => {
          const copy = await original.deliveriesCopy(madeOn(id)!, '');
          const current = copy.changed
            ? copy.data.records.find(({ record }) => record.id === id)!
            : expect.unreachable();
          return { kind: 'conflict', current };
        }),
    });
    await user.click(await screen.findByRole('button', { name: words.myDeliveries.fail }));
    await user.click(await screen.findByRole('radio', { name: words.orders.reasonAway }));
    await user.click(screen.getByRole('button', { name: words.myDeliveries.failMain }));
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));
    await waitFor(() => expect(moved.api.failDelivery).toHaveBeenCalledOnce());
  });

  it('draws no such press on a delivery already cancelled, and says why it was, in the driver’s page', async () => {
    openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      language: 'vi',
      override: (spied, original) =>
        spied.deliveriesCopy.mockImplementation(async (day, version) => {
          const read = await original.deliveriesCopy(day, version);
          if (!read.changed) return read;
          const records = read.data.records.map((doc) =>
            doc.record.id === mine.id
              ? {
                  ...doc,
                  record: { ...doc.record, state: 'cancelled' as const, cancelReason: 'Hết hàng' },
                }
              : doc,
          );
          return { ...read, data: { ...read.data, records } };
        }),
    });
    expect(
      await screen.findByText(words.orders.cancelledWhy.replace('{{reason}}', 'Hết hàng')),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.myDeliveries.fail })).toBeNull();
  });
});

describe('an order whose goods are on their way back', () => {
  it('says so, and whoever counts stock presses "Đã nhận lại hàng", which sends the version and clears the line', async () => {
    const drawn = openApp(`/orders/${order.id}`, {
      language: 'vi',
      override: (spied, original) => {
        returning(spied, original);
        spied.receiveOrderBack.mockImplementation(async (id) => {
          const copy = await spied.ordersCopy(order.day, '');
          const doc = copy.changed
            ? copy.data.records.find(({ record }) => record.id === id)!
            : expect.unreachable();
          return { kind: 'done', doc: received(doc) as never };
        });
      },
    });
    await heading(order.number);
    expect(await screen.findByText(words.orders.returning)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.orders.receivedBack }));

    await waitFor(() => expect(drawn.api.receiveOrderBack).toHaveBeenCalledOnce());
    const [at, body] = drawn.api.receiveOrderBack.mock.calls[0];
    expect([at, Object.keys(body), body.version.length > 0]).toEqual([order.id, ['version'], true]);
    await waitFor(() => expect(screen.queryByText(words.orders.returning)).toBeNull());
  });

  it('takes an answer with no order, as who may not see orders is answered, and says no failure', async () => {
    const drawn = openApp(`/orders/${order.id}`, {
      language: 'vi',
      override: (spied, original) => {
        returning(spied, original);
        spied.receiveOrderBack.mockResolvedValue({ kind: 'done', doc: null });
      },
    });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.receivedBack }));

    await waitFor(() => expect(drawn.api.receiveOrderBack).toHaveBeenCalledOnce());
    expect(screen.queryByText(words.orders.receivedBackFailed)).toBeNull();
  });

  it('says it to a person who may not count stock with no press, and says nothing of an order whose goods did not leave', async () => {
    const drawn = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied, original) => {
        returning(spied, original);
        spied.me.mockImplementation(async () => {
          const read = await original.me();
          return {
            user: {
              ...read.user,
              permissions: { ...read.user.permissions, 'products.canEdit': false },
            },
          };
        });
      },
    });
    await heading(order.number);
    expect(await screen.findByText(words.orders.returning)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.receivedBack })).toBeNull();
    drawn.unmount();

    openApp(`/orders/${order.id}`, { language: 'vi' });
    await heading(order.number);
    expect(screen.queryByText(words.orders.returning)).toBeNull();
  });

  it('says the press failed, or that it was forbidden, or shows their newer order where it moved', async () => {
    const refusing = (error: () => Error) => (spied: Spied, original: Api) => {
      returning(spied, original);
      spied.receiveOrderBack.mockImplementation(() => Promise.reject(error()));
    };
    const failed = openApp(`/orders/${order.id}`, {
      language: 'vi',
      override: refusing(() => new ApiError(503)),
    });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.receivedBack }));
    expect((await screen.findByRole('alert')).textContent).toBe(words.orders.receivedBackFailed);
    failed.unmount();

    const forbidden = openApp(`/orders/${order.id}`, {
      language: 'vi',
      override: refusing(() => new ApiError(403)),
    });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.receivedBack }));
    expect((await screen.findByRole('alert')).textContent).toBe(words.orders.receivedBackForbidden);
    forbidden.unmount();

    const moved = openApp(`/orders/${order.id}`, {
      language: 'vi',
      override: (spied, original) => {
        returning(spied, original);
        spied.receiveOrderBack.mockImplementation(async (id) => {
          const copy = await original.ordersCopy(order.day, '');
          const current = copy.changed
            ? copy.data.records.find(({ record }) => record.id === id)!
            : expect.unreachable();
          return { kind: 'conflict', current };
        });
      },
    });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.receivedBack }));
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));
    await waitFor(() => expect(moved.api.receiveOrderBack).toHaveBeenCalledOnce());
  });
});

describe('a draft whose goods are still on their way back', () => {
  it('leaves the filled button to the confirm: "Đã nhận lại hàng" is offered plain', async () => {
    openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied, original) =>
        changeOrders(spied, original, (doc) =>
          doc.record.id === order.id
            ? {
                ...doc,
                record: {
                  ...doc.record,
                  state: 'draft',
                  request: null,
                  goods: 'out',
                  returning: true,
                },
              }
            : doc,
        ),
    });
    await heading(order.number);
    const press = await screen.findByRole('button', { name: words.orders.receivedBack });
    expect(press.closest('[data-meaning]')!.getAttribute('data-meaning')).toBe('other');
  });
});
