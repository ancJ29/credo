import { DAY_CLOSED, type OrderDoc, addDays } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { choose, named } from '../../../tests/choose';
import { openApp, type Spied } from '../../../tests/open';
import { changeOrders, orderDocsOn } from '../../../tests/orders';
import { menuAct, pressMenuAct } from '../../../tests/orderMenu';
import { shownDay } from '../../day';
import { typeDay } from '../../../tests/typeDay';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { ApiError, type Api } from '../../api';
import { CHECK_EVERY_MS } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const TUNG = 'EMP-0005';
const OFFICE = 'EMP-0001';
const WAREHOUSE = 'EMP-0004';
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

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

describe('order-correct: a confirmed order put right', () => {
  it.each(['phone', 'wide'] as const)(
    'at %s: "Sửa đơn" opens the lines and the note, the save sends the version and the lines typed, and the form closes on the answer',
    async (width) => {
      atWidth(width);
      const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
      await heading(order.number);
      expect(drawn.api.correctOrder).not.toHaveBeenCalled();
      await pressMenuAct(user, words.orders.correct);
      const boxes = await screen.findAllByLabelText(words.orders.quantity);
      // each line's box, and from 768 the box of the row that adds a product: a phone draws it once one is chosen
      expect(boxes).toHaveLength(order.lines.length + (width === 'phone' ? 0 : 1));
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
      expect(await menuAct(user, words.orders.correct)).toBeTruthy();
    },
  );

  it('a change of a quantity alone sends no note', async () => {
    const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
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
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', confirmed: true });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    const rowBox = (await screen.findAllByLabelText(words.orders.quantity))[0];
    const save = () => screen.getByRole('button', { name: words.orders.correctSave });
    await user.clear(rowBox);
    await user.type(rowBox, 'abc');
    expect(save().hasAttribute('disabled')).toBe(true);
    await user.clear(rowBox);
    await user.type(rowBox, '3');
    expect(save().hasAttribute('disabled')).toBe(false);
    // the only line cannot be removed, and says why
    expect(screen.getByText(words.orders.lineStays)).toBeTruthy();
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
    // said once the box is left, never at the first wrong key
    expect(added.getAttribute('aria-invalid')).not.toBe('true');
    await user.tab();
    expect(added.getAttribute('aria-invalid')).toBe('true');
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
    // a product the order holds grows by the quantity, never a second line
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(order.lines[0].name),
    );
    await user.type(screen.getAllByLabelText(words.orders.quantity).at(-1)!, '9');
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    await waitFor(() =>
      expect(screen.getAllByLabelText<HTMLInputElement>(words.orders.quantity)[0].value).toBe('12'),
    );
    expect(screen.getAllByLabelText(words.orders.quantity)).toHaveLength(order.lines.length + 2);
    // now a row may be removed, and nothing says it may not
    expect(screen.queryByText(words.orders.lineStays)).toBeNull();
    const removes = screen.getAllByRole('button', { name: /^Xóa / });
    expect(removes.every((press) => !press.hasAttribute('disabled'))).toBe(true);
    await user.click(removes[0]);
    await waitFor(() =>
      expect(screen.getAllByLabelText(words.orders.quantity)).toHaveLength(order.lines.length + 1),
    );
    // closed again by "Hủy", nothing sent
    await user.click(screen.getByRole('button', { name: words.person.stopEdit }));
    expect(await menuAct(user, words.orders.correct)).toBeTruthy();
  });

  it('says it could not be saved, and shows their newer order on a conflict', async () => {
    const failing = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      cue: 'correctOrder:503',
    });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    expect((await screen.findAllByRole('alert')).map((one) => one.textContent)).toContain(
      words.orders.correctFailed,
    );
    failing.unmount();

    // somebody else writes the note between the form's read and its save
    openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied, original) =>
        spied.correctOrder.mockImplementationOnce(async (id, request) => {
          await original.correctOrder(id, { ...request, note: 'Của người khác' });
          return original.correctOrder(id, request);
        }),
    });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    // what changed is said line by line, the form stays and keeps what was typed
    expect(await screen.findByText(words.orders.moved)).toBeTruthy();
    expect(screen.getByText(/Của người khác/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: words.orders.correct })).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>(words.orders.note).value).toBe(
      `${order.note ?? ''}x`,
    );
  });

  /** The form's own "Hủy": the status row's cancel reads the same. */
  const stopForm = () =>
    user.click(
      within(document.querySelector<HTMLElement>('[data-open-form]')!).getByRole('button', {
        name: words.person.stopEdit,
      }),
    );

  it('opened again after "Hủy sửa", the form holds the order and not what was typed, and no old failure', async () => {
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', cue: 'correctOrder:503' });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    const box = (await screen.findAllByLabelText<HTMLInputElement>(words.orders.quantity))[0];
    const before = box.value;
    await user.clear(box);
    await user.type(box, '50');
    await user.type(screen.getByLabelText(words.orders.note), 'x');
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named('Đá 1x2'),
    );
    await user.type(screen.getAllByLabelText(words.orders.quantity).at(-1)!, '3');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    expect(await screen.findByText(words.orders.correctFailed)).toBeTruthy();
    await stopForm();
    expect(screen.queryByText(words.orders.correctFailed)).toBeNull();

    await pressMenuAct(user, words.orders.correct);
    const again = await screen.findAllByLabelText<HTMLInputElement>(words.orders.quantity);
    expect(again).toHaveLength(order.lines.length + 1);
    expect([again[0].value, again.at(-1)!.value]).toEqual([before, '']);
    expect(screen.getByLabelText<HTMLTextAreaElement>(words.orders.note).value).toBe(
      order.note ?? '',
    );
    expect(
      screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.product }).value,
    ).toBe('');
    expect(screen.queryByText(words.orders.correctFailed)).toBeNull();
  });

  it('"Sửa đơn" is not offered again while the form is open, and what was typed stays', async () => {
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await user.type(await screen.findByLabelText(words.orders.note), 'Gọi trước');
    // while the form is open the page draws no press beside it, so nothing can start it over
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.correct })).toBeNull();
    expect(screen.getByLabelText<HTMLTextAreaElement>(words.orders.note).value).toBe(
      `${order.note ?? ''}Gọi trước`,
    );
  });

  it('opened after a newer order arrived, the form holds the newer lines and note', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    await stopForm();
    // someone else puts the order right from another device
    const [saved] = (await orderDocsOn(drawn.api, order.day)).filter(
      (one) => one.record.id === order.id,
    );
    await drawn.api.correctOrder(order.id, {
      version: saved.v,
      lines: order.lines.map(({ productId }) => ({ productId, quantity: 11 })),
      note: 'Sửa ở máy khác',
    });
    vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    expect((await screen.findAllByText('Sửa ở máy khác')).length).toBeGreaterThan(0);
    await pressMenuAct(user, words.orders.correct);
    expect(screen.getByLabelText<HTMLTextAreaElement>(words.orders.note).value).toBe(
      'Sửa ở máy khác',
    );
    expect(screen.getAllByLabelText<HTMLInputElement>(words.orders.quantity)[0].value).toBe('11');
    vi.useRealTimers();
  });

  it('the save takes the product chosen and not yet added, and keeps it as a line where it fails', async () => {
    const drawn = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      cue: 'correctOrder:503',
    });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named('Đá 1x2'),
    );
    await user.type(screen.getAllByLabelText(words.orders.quantity).at(-1)!, '5');
    const save = screen.getByRole('button', { name: words.orders.correctSave });
    await user.click(save);
    await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledOnce());
    const [, body] = drawn.api.correctOrder.mock.calls[0];
    expect(body.lines).toHaveLength(order.lines.length + 1);
    expect(body.lines.at(-1)!.quantity).toBe(5);
    expect(await screen.findByText(words.orders.correctFailed)).toBeTruthy();
    expect(screen.getAllByLabelText(words.orders.quantity)).toHaveLength(order.lines.length + 2);
  });

  it('a product the order holds, chosen and not added, grows by the typed quantity at the save; a name never chosen or a bad quantity holds the save', async () => {
    const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    const save = () =>
      screen.getByRole<HTMLButtonElement>('button', { name: words.orders.correctSave });
    const picker = () =>
      screen.getByRole<HTMLInputElement>('combobox', { name: words.orders.product });
    const added = () => screen.getAllByLabelText(words.orders.quantity).at(-1)!;
    expect(save().disabled).toBe(false);
    await user.type(picker(), 'Đá');
    expect(save().disabled).toBe(true);
    await user.clear(picker());
    expect(save().disabled).toBe(false);
    await user.type(added(), 'abc');
    expect(save().disabled).toBe(true);
    await user.clear(added());
    await choose(user, picker(), named(order.lines[0].name));
    await user.type(added(), '9');
    await user.click(save());
    await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledOnce());
    const [, body] = drawn.api.correctOrder.mock.calls[0];
    expect(body.lines.map((line) => line.quantity)).toEqual([
      order.lines[0].quantity + 9,
      ...order.lines.slice(1).map((line) => line.quantity),
    ]);
  });

  it('“Thêm” on a product the order holds adds to its line, and the save sends the sum once', async () => {
    const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await choose(
      user,
      await screen.findByRole('combobox', { name: words.orders.product }),
      named(order.lines[0].name),
    );
    await user.type(screen.getAllByLabelText(words.orders.quantity).at(-1)!, '5');
    await user.click(screen.getByRole('button', { name: words.orders.addLine }));
    expect(screen.getAllByLabelText<HTMLInputElement>(words.orders.quantity)[0].value).toBe(
      String(order.lines[0].quantity + 5),
    );
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    await waitFor(() => expect(drawn.api.correctOrder).toHaveBeenCalledOnce());
    expect(drawn.api.correctOrder.mock.calls[0][1].lines.map((line) => line.quantity)).toEqual([
      order.lines[0].quantity + 5,
      ...order.lines.slice(1).map((line) => line.quantity),
    ]);
  });

  it('is not offered to a person who may not edit orders, nor to an order whose goods are set aside or whose delivery has gone on', async () => {
    const viewer = openApp(`/orders/${order.id}`, { as: WAREHOUSE, language: 'vi' });
    await heading(order.number);
    // no "⋯" menu at all: nothing in it is allowed
    expect(screen.queryByRole('button', { name: words.person.moreActs })).toBeNull();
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
    expect(await menuAct(user, words.orders.correct)).toBeNull();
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
    expect(await menuAct(user, words.orders.correct)).toBeNull();
  });
});

describe('a correction that meets a newer order', () => {
  /** The note typed, then saved while the server has moved on as `meanwhile` leaves it. */
  const saveOver = async (
    meanwhile: (spied: Spied, original: Api) => void,
    override: { confirmed?: true } = {},
  ) => {
    const drawn = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      ...override,
      override: meanwhile,
    });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    await user.click(screen.getByRole('button', { name: words.orders.correctSave }));
    return drawn;
  };
  /** A colleague marks it urgent, which moves the version and changes nothing of the form. */
  const touch = async (original: Api) => {
    const [doc] = (await orderDocsOn(original, order.day)).filter(
      (one) => one.record.id === order.id,
    );
    await original.markOrderUrgent(order.id, {
      version: doc.v,
      urgent: doc.record.urgent !== true,
    });
  };
  const typedNote = `${order.note ?? ''}x`;

  it('goes again by itself over the newer version where nothing of the form changed', async () => {
    const drawn = await saveOver((spied, original) =>
      spied.correctOrder.mockImplementationOnce(async (id, request) => {
        await touch(original);
        return original.correctOrder(id, request);
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: words.orders.correct })).toBeNull(),
    );
    expect(drawn.api.correctOrder).toHaveBeenCalledTimes(2);
    const [first, again] = drawn.api.correctOrder.mock.calls.map(([, request]) => request);
    expect([again.note, again.lines]).toEqual([first.note, first.lines]);
    expect(again.version).not.toBe(first.version);
  });

  it('that moves again as it goes again keeps what was typed and says nothing changed by line', async () => {
    await saveOver((spied, original) =>
      spied.correctOrder.mockImplementation(async (id, request) => {
        await touch(original);
        return original.correctOrder(id, request);
      }),
    );
    expect(await screen.findByText(words.orders.conflict)).toBeTruthy();
    expect(screen.queryByText(words.orders.moved)).toBeNull();
    expect(screen.getByLabelText<HTMLTextAreaElement>(words.orders.note).value).toBe(typedNote);
  });

  it('cancelled meanwhile is not sent again, and what was typed stays with the save shut', async () => {
    const drawn = await saveOver((spied, original) =>
      spied.correctOrder.mockImplementationOnce(async (id, request) => {
        const [doc] = (await orderDocsOn(original, order.day)).filter(
          (one) => one.record.id === id,
        );
        await original.cancelOrder(id, { version: doc.v });
        return original.correctOrder(id, request);
      }),
    );
    expect(await screen.findByText(words.orders.locked)).toBeTruthy();
    expect(drawn.api.correctOrder).toHaveBeenCalledOnce();
    expect(screen.getByLabelText<HTMLTextAreaElement>(words.orders.note).value).toBe(typedNote);
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: words.orders.correctSave }).disabled,
    ).toBe(true);
  });

  it('that changed the note while the typed correction was away says theirs', async () => {
    const held = new Map<string, string>();
    const heldStore = {
      get: (key: string) => Promise.resolve(held.get(key)),
      set: (key: string, value: string) => Promise.resolve(held.set(key, value)),
      del: (key: string) => Promise.resolve(held.delete(key)),
      keys: () => Promise.resolve([...held.keys()]),
    };
    const open = (override?: (spied: Spied, original: Api) => void) =>
      openApp(`/orders/${order.id}`, {
        as: OFFICE,
        language: 'vi',
        heldStore,
        ...(override ? { override } : {}),
      });
    const first = open();
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    await user.type(await screen.findByLabelText(words.orders.note), 'x');
    await waitFor(() => expect(held.size).toBe(1));
    first.unmount();

    open((spied, original) =>
      changeOrders(spied, original, (doc) =>
        doc.record.id === order.id
          ? { v: `${doc.v}0`, record: { ...doc.record, note: 'Của người khác' } }
          : doc,
      ),
    );
    await user.click(await screen.findByRole('button', { name: words.orders.editGoOn }));
    expect(await screen.findByText(words.orders.moved)).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>(words.orders.note).value).toBe(typedNote);
  });

  it('nothing to do with a press of Enter in a line’s box: the form is not saved by it', async () => {
    const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    await pressMenuAct(user, words.orders.correct);
    const box = (await screen.findAllByLabelText(words.orders.quantity))[0];
    await user.clear(box);
    await user.type(box, '7{Enter}');
    expect(drawn.api.correctOrder).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: words.orders.correct })).toBeTruthy();
  });
});

describe('order-correct: the day moved from the order’s page', () => {
  it('moves the day by the pencil beside it, in a window, over the delivery’s version, the order reading the new day', async () => {
    const drawn = openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi' });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.moveDay }));
    const box = await screen.findByLabelText<HTMLInputElement>(
      new RegExp(`^${words.orders.moveDayLabel}`),
    );
    const later = addDays(mine.day, 2);
    typeDay(box, later);
    await user.click(await screen.findByRole('button', { name: words.parts.save }));
    await waitFor(() => expect(drawn.api.moveDelivery).toHaveBeenCalledOnce());
    const [at, body] = drawn.api.moveDelivery.mock.calls[0];
    expect([at, body.day, body.version.length > 0]).toEqual([mine.id, later, true]);
    // the window closes and the page says it
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('status')).textContent).toContain(
      words.orders.dayMoved.replace('{{day}}', shownDay(later, 'vi')),
    );
  });

  it('has no pencil for someone who may not change an order', async () => {
    openApp(`/orders/${order.id}`, { as: 'EMP-0004', language: 'vi' });
    await heading(order.number);

    expect(await screen.findByText(words.orders.deliverOn)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.moveDay })).toBeNull();
  });

  it('says the driver’s day is closed where the BFF refuses the move for it', async () => {
    openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied) =>
        spied.moveDelivery.mockRejectedValue(new ApiError(400, true, null, DAY_CLOSED)),
    });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.moveDay }));
    const box = await screen.findByLabelText<HTMLInputElement>(
      new RegExp(`^${words.orders.moveDayLabel}`),
    );
    typeDay(box, addDays(mine.day, 2));
    await user.click(await screen.findByRole('button', { name: words.parts.save }));
    expect((await screen.findAllByRole('alert')).map((one) => one.textContent)).toContain(
      words.orders.moveClosed,
    );
  });

  it('says it could not be moved, and offers their newer delivery', async () => {
    openApp(`/orders/${order.id}`, { as: OFFICE, language: 'vi', cue: 'moveDelivery:409' });
    await heading(order.number);
    await user.click(await screen.findByRole('button', { name: words.orders.moveDay }));
    const box = await screen.findByLabelText<HTMLInputElement>(
      new RegExp(`^${words.orders.moveDayLabel}`),
    );
    typeDay(box, addDays(mine.day, 2));
    await user.click(await screen.findByRole('button', { name: words.parts.save }));
    await user.click(await screen.findByRole('button', { name: words.orders.showTheirs }));
  });
});

describe('a correction is told by no line', () => {
  const marked = (doc: OrderDoc): OrderDoc =>
    doc.record.id === order.id
      ? { ...doc, record: { ...doc.record, request: null, corrected: mark } }
      : doc;
  /** The driver's waiting note as the server keeps it after a correction, its mark on. */
  const corrected = (spied: Spied, original: Api) =>
    spied.deliveriesCopy.mockImplementation(async (day, version) => {
      const answer = await original.deliveriesCopy(day, version);
      if (!answer.changed) return answer;
      const records = answer.data.records.map((doc) =>
        doc.record.id === mine.id ? { ...doc, record: { ...doc.record, corrected: mark } } : doc,
      );
      return { ...answer, data: { ...answer.data, records } };
    });
  const told = () => screen.queryByText(/Đơn vừa được sửa/);

  it('not on the order’s page, on the driver’s list or on the driver’s page, while the record holds the mark', async () => {
    const office = openApp(`/orders/${order.id}`, {
      as: OFFICE,
      language: 'vi',
      override: (spied, original) => changeOrders(spied, original, marked),
    });
    await heading(order.number);
    expect(told()).toBeNull();
    office.unmount();

    const list = openApp('/my-deliveries', { as: TUNG, language: 'vi', override: corrected });
    expect(await screen.findByRole('link', { name: new RegExp(mine.number) })).toBeTruthy();
    expect(told()).toBeNull();
    list.unmount();

    openApp(`/my-deliveries/${mine.id}`, { as: TUNG, language: 'vi', override: corrected });
    expect(await screen.findByText(mine.customer.name)).toBeTruthy();
    expect(told()).toBeNull();
  });
});
