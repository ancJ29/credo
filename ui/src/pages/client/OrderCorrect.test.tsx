import { DAY_CLOSED, madeOn, type OrderDoc, SEND_AHEAD_DAYS, addDays } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders } from '../../../tests/orders';
import { typeDay } from '../../../tests/typeDay';
import { atWidth } from '../../../tests/width';
import { ApiError, type Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const OFFICE = 'EMP-0001';
const [WAREHOUSE, DESK] = ['EMP-0004', 'EMP-0002'];
const mine = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === TUNG,
)!;
const { order: reference } = mine;
const order = DEMO_ORDERS.find((one) => one.id === reference.id)!;
const heading = (number: string) =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', number),
  });
const AT = Date.parse(`${DEMO_TODAY}T09:00:00Z`);
const mark = { at: AT, by: 'Lan' };

afterEach(() => atWidth('wide'));

/** The press that opens the correction: a button on the page, and on a phone one of the ⋯ menu's. */
const correctButton = async (width: 'phone' | 'wide') => {
  if (width === 'phone')
    await user.click(await screen.findByRole('button', { name: words.person.moreActs }));
  return await screen.findByRole('button', { name: words.orders.correct });
};

describe('order-correct: a confirmed order put right', () => {
  it.each(['phone', 'wide'] as const)(
    'at %s: "Sửa đơn" opens the lines and the note, the save sends the version and the lines typed, and the form closes on the answer',
    async (width) => {
      atWidth(width);
      const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
      await heading(order.number);
      expect(drawn.api.correctOrder).not.toHaveBeenCalled();
      await user.click(await correctButton(width));
      const boxes = await screen.findAllByLabelText(words.orders.quantity);
      // each line's box, and the box of the row that adds a product
      expect(boxes).toHaveLength(order.lines.length + 1);
      // nothing changed: nothing to save
      expect(
        screen.getByRole('button', { name: words.orders.correctSave }).hasAttribute('disabled'),
      ).toBe(true);
      await user.clear(boxes[0]);
      await user.type(boxes[0], '7');
      await user.type(screen.getByLabelText(words.orders.note), 'Gọi trước');
      await user.click(screen.getByRole('button', { name: words.orders.correctSave }));

      await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledOnce());
      const [id, body] = drawn.api.correctOrder.mock.calls[0];
      expect(id).toBe(order.id);
      expect(body.lines.map((line) => line.quantity)).toEqual([
        7,
        ...order.lines.slice(1).map((line) => line.quantity),
      ]);
      expect(body.note).toBe('Gọi trước');
      expect(body.version.length).toBeGreaterThan(0);
      // the form is closed again, and the press to open it is drawn anew
      expect(screen.queryByLabelText(words.orders.quantity)).toBeNull();
      expect(await correctButton(width)).toBeTruthy();
    },
  );

  it('a change of a quantity alone sends no note', async () => {
    const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.correct }));
    const box = (await screen.findAllByLabelText(words.orders.quantity))[0];
    await user.clear(box);
    await user.type(box, '8');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledOnce());
    expect(Object.keys(drawn.api.correctOrder.mock.calls[0][1]).sort()).toEqual([
      'lines',
      'version',
    ]);
  });

  it('a product is added with its own quantity, a row is removed (never the last one), and a quantity that is no quantity shuts the save', async () => {
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', bareFlow: true });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.correct }));
    const rowBox = (await screen.findAllByLabelText(words.orders.quantity))[0];
    const save = () => screen.getByRole('button', { name: words.orders.correctSave });
    await user.clear(rowBox);
    await user.type(rowBox, 'abc');
    expect(save().hasAttribute('disabled')).toBe(true);
    await user.clear(rowBox);
    await user.type(rowBox, '3');
    expect(save().hasAttribute('disabled')).toBe(false);
    // the only line cannot be removed
    expect(
      screen.getByRole('button', { name: /^Xóa /, hidden: false }).hasAttribute('disabled'),
    ).toBe(true);
    // a product of the lists is added with its own quantity, and no quantity but a number adds it
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named('Đá 1x2'),
    );
    const added = (await screen.findAllByLabelText(words.orders.quantity)).at(-1)!;
    await user.type(added, 'x');
    expect(
      screen.getByRole('button', { name: words.orders.addLine }).hasAttribute('disabled'),
    ).toBe(true);
    await user.clear(added);
    // no quantity typed counts as one
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await waitFor(() =>
      expect(screen.getAllByLabelText(words.orders.quantity)).toHaveLength(order.lines.length + 2),
    );
    const second = screen.getAllByLabelText<HTMLInputElement>(words.orders.quantity)[1];
    expect(second.value).toBe('1');
    await user.clear(second);
    await user.type(second, '4');
    expect(second.value).toBe('4');
    // a product the order holds takes the new quantity, never a second line
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(order.lines[0].name),
    );
    await user.type(screen.getAllByLabelText(words.orders.quantity).at(-1)!, '9');
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await waitFor(() =>
      expect(screen.getAllByLabelText<HTMLInputElement>(words.orders.quantity)[0].value).toBe('9'),
    );
    expect(screen.getAllByLabelText(words.orders.quantity)).toHaveLength(order.lines.length + 2);
    // now a row may be removed
    const removes = screen.getAllByRole('button', { name: /^Xóa / });
    expect(removes.every((press) => !press.hasAttribute('disabled'))).toBe(true);
    await user.click(removes[0]);
    await waitFor(() =>
      expect(screen.getAllByLabelText(words.orders.quantity)).toHaveLength(order.lines.length + 1),
    );
    // closed again by "Hủy", nothing sent
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
    expect(await screen.findByRole('button', { name: words.orders.correct })).toBeTruthy();
  });

  it('says it could not be saved, and shows their newer order on a conflict', async () => {
    const failing = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      cue: 'correctOrder:503',
    });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.correct }));
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    expect((await screen.findAllByRole('alert')).map((one) => one.textContent)).toContain(
      words.orders.correctFailed,
    );
    failing.unmount();

    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', cue: 'correctOrder:409' });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.correct }));
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));
    expect(screen.getByRole('heading', { name: words.orders.correct })).toBeTruthy();
  });

  it('is not offered to a person who may not edit orders, nor to an order whose goods are set aside or whose delivery has gone on', async () => {
    const viewer = openApp(`/orders/${order.id}`, { as: WAREHOUSE, language: 'vi' });
    await heading(order.number);
    expect(screen.queryByRole('button', { name: words.orders.correct })).toBeNull();
    viewer.unmount();

    const held = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied, original) =>
        changeOrders(spied, original, (doc) =>
          doc.record.id === order.id ? { ...doc, record: { ...doc.record, goods: 'held' } } : doc,
        ),
    });
    await heading(order.number);
    expect(screen.queryByRole('button', { name: words.orders.correct })).toBeNull();
    held.unmount();

    openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied, original) =>
        spied.deliveriesCopy.mockImplementation(async (day, version) => {
          const read = await original.deliveriesCopy(day, version);
          if (!read.changed) return read;
          const records = read.data.records.map((doc) =>
            doc.record.id === mine.id
              ? { ...doc, record: { ...doc.record, status: 'picked-up' } }
              : doc,
          );
          return { ...read, data: { ...read.data, records } };
        }),
    });
    await heading(order.number);
    expect(screen.queryByRole('button', { name: words.orders.correct })).toBeNull();
  });
});

describe('order-correct: the day moved from the order’s page', () => {
  it('draws the delivery’s day card on the order and moves the day over the delivery’s version, the order reading the new day', async () => {
    const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    const box = await screen.findByLabelText<HTMLInputElement>(
      new RegExp(`^${words.orders.moveDayLabel}`),
    );
    const later = addDays(mine.day, 2);
    expect(
      screen.getByText(
        words.orders.moveDayLast.replace(
          '{{day}}',
          new Intl.DateTimeFormat('vi', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
          }).format(Date.parse(`${addDays(madeOn(mine.id) as string, SEND_AHEAD_DAYS)}T12:00:00`)),
        ),
      ),
    ).toBeTruthy();
    typeDay(box, later);
    await user.click(await screen.findByRole('button', { name: words.orders.moveDaySubmit }));
    await waitFor(() => expect(drawn.api.moveDelivery).toHaveBeenCalledOnce());
    const [at, body] = drawn.api.moveDelivery.mock.calls[0];
    expect([at, body.day, body.version.length > 0]).toEqual([mine.id, later, true]);
    expect((await screen.findAllByRole('status')).length).toBeGreaterThan(0);
  });

  it('says the driver’s day is closed where the BFF refuses the move for it', async () => {
    openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied) =>
        spied.moveDelivery.mockRejectedValue(new ApiError(400, true, null, DAY_CLOSED)),
    });
    await heading(order.number);
    const box = await screen.findByLabelText<HTMLInputElement>(
      new RegExp(`^${words.orders.moveDayLabel}`),
    );
    typeDay(box, addDays(mine.day, 2));
    await user.click(await screen.findByRole('button', { name: words.orders.moveDaySubmit }));
    expect((await screen.findAllByRole('alert')).map((one) => one.textContent)).toContain(
      words.orders.moveClosed,
    );
  });

  it('says it could not be moved, and offers their newer delivery', async () => {
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', cue: 'moveDelivery:409' });
    await heading(order.number);
    const box = await screen.findByLabelText<HTMLInputElement>(
      new RegExp(`^${words.orders.moveDayLabel}`),
    );
    typeDay(box, addDays(mine.day, 2));
    await user.click(await screen.findByRole('button', { name: words.orders.moveDaySubmit }));
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));
  });
});

describe('order-correct: the next person told', () => {
  const marked = (doc: OrderDoc): OrderDoc =>
    doc.record.id === order.id
      ? {
          ...doc,
          record: { ...doc.record, request: null, corrected: mark },
        }
      : doc;

  it('the driver reads "Đơn vừa được sửa lúc …" on the page and the card of a waiting delivery, and "Đã hiểu" sends the version and clears the line', async () => {
    let read = false;
    const corrected = (spied: Spied, original: Api) =>
      spied.deliveriesCopy.mockImplementation(async (day, version) => {
        const answer = await original.deliveriesCopy(day, version);
        if (!answer.changed) return answer;
        const records = answer.data.records.map((doc) =>
          doc.record.id === mine.id && !read
            ? { ...doc, record: { ...doc.record, corrected: mark } }
            : doc,
        );
        return { ...answer, data: { ...answer.data, records } };
      });
    const list = openApp('/my-deliveries', { as: TUNG, language: 'vi', override: corrected });
    expect(
      (await screen.findAllByText(/^Đơn vừa được sửa lúc \d\d:\d\d\.$/)).length,
    ).toBeGreaterThan(0);
    list.unmount();

    const drawn = openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      language: 'vi',
      override: (spied, original) => {
        corrected(spied, original);
        spied.seenDelivery.mockImplementation(async (id) => {
          read = true;
          const answer = await original.deliveriesCopy(madeOn(id)!, '');
          const doc = answer.changed
            ? answer.data.records.find(({ record }) => record.id === id)!
            : expect.unreachable();
          return {
            kind: 'done',
            doc: { ...doc, copy: { before: '', after: '' }, order: null },
          } as never;
        });
      },
    });
    const line = await screen.findByText(/^Đơn vừa được sửa lúc \d\d:\d\d\.$/);
    expect(line.textContent).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: words.orders.seen }));
    await waitFor(() => expect(drawn.api.seenDelivery).toHaveBeenCalledOnce());
    expect(drawn.api.seenDelivery.mock.calls[0][0]).toBe(mine.id);
    await waitFor(() => expect(screen.queryByText(/^Đơn vừa được sửa lúc/)).toBeNull());
  });

  it('an order put right with no delivery live carries the line, read away by anybody where no turn is set', async () => {
    const drawn = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied, original) => {
        changeOrders(spied, original, marked);
        spied.seenOrder.mockImplementation(async (id) => {
          const read = await original.ordersCopy(order.day, '');
          const doc = read.changed
            ? read.data.records.find(({ record }) => record.id === id)!
            : expect.unreachable();
          const { corrected: _gone, ...record } = doc.record;
          changeOrders(spied, original, (one) => (one.record.id === id ? { ...one, record } : one));
          return {
            kind: 'done',
            doc: { ...doc, record, copy: { before: '', after: '' }, request: null },
          } as never;
        });
      },
    });
    await heading(order.number);
    expect(await screen.findByText(/^Đơn vừa được sửa lúc \d\d:\d\d\.$/)).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: words.orders.seen }));
    await waitFor(() => expect(drawn.api.seenOrder).toHaveBeenCalledOnce());
    expect(drawn.api.seenOrder.mock.calls[0][0]).toBe(order.id);
    await waitFor(() => expect(screen.queryByText(/^Đơn vừa được sửa lúc/)).toBeNull());
  });

  it('shows their newer record where a press to read meets one', async () => {
    const first = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      cue: 'seenOrder:409',
      override: (spied, original) => changeOrders(spied, original, marked),
    });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.seen }));
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));
    expect(await screen.findByRole('button', { name: words.orders.seen })).toBeTruthy();
    first.unmount();

    openApp(`/my-deliveries/${mine.id}`, {
      as: TUNG,
      language: 'vi',
      cue: 'seenDelivery:409',
      override: (spied, original) =>
        spied.deliveriesCopy.mockImplementation(async (day, version) => {
          const answer = await original.deliveriesCopy(day, version);
          if (!answer.changed) return answer;
          const records = answer.data.records.map((doc) =>
            doc.record.id === mine.id
              ? { ...doc, record: { ...doc.record, corrected: mark } }
              : doc,
          );
          return { ...answer, data: { ...answer.data, records } };
        }),
    });
    await user.click(await screen.findByRole('button', { name: words.orders.seen }));
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));
    // their newer delivery holds no mark: the line is gone
    await waitFor(() => expect(screen.queryByText(/^Đơn vừa được sửa lúc/)).toBeNull());
  });

  it('says it could not be recorded where the press fails', async () => {
    openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      cue: 'seenOrder:503',
      override: (spied, original) => changeOrders(spied, original, marked),
    });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.seen }));
    expect((await screen.findAllByRole('alert')).map((one) => one.textContent)).toContain(
      words.orders.seenFailed,
    );
  });

  it('where the order’s status is a department’s turn, that department reads it away and others only read the line', async () => {
    const turnOf = (doc: OrderDoc): OrderDoc =>
      doc.record.id === order.id
        ? {
            ...doc,
            record: (({ goods: _held, ...rest }) => rest)({
              ...doc.record,
              request: null,
              corrected: mark,
              status: undefined,
            }),
          }
        : doc;
    const other = openApp(`/orders/${order.id}`, {
      as: DESK,
      language: 'vi',
      ownStatuses: 'turns',
      override: (spied, original) => changeOrders(spied, original, turnOf),
    });
    await heading(order.number);
    expect(await screen.findByText(/^Đơn vừa được sửa lúc/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.seen })).toBeNull();
    other.unmount();

    openApp(`/orders/${order.id}`, {
      as: WAREHOUSE,
      language: 'vi',
      ownStatuses: 'turns',
      override: (spied, original) => changeOrders(spied, original, turnOf),
    });
    await heading(order.number);
    await waitFor(() => {
      const alert = screen.getByText(/^Đơn vừa được sửa lúc/);
      expect(
        within(alert.closest('[role="note"]') as HTMLElement).getByRole('button', {
          name: words.orders.seen,
        }),
      ).toBeTruthy();
    });
  });
});
