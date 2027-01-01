import { DEMO_ORDERS, DEMO_WAREHOUSE_LINE } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { byRoot, openApp } from '../../../tests/open';
import { pickRow, pressBox, sheetOf } from '../../../tests/pickSheet';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import type { OrderResult } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { unhurried } from '../../../tests/taps';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
/** The one confirmed order of the data set that has no delivery. */
const free = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request === null)!;
const given = DEMO_ORDERS.find((one) => one.state === 'confirmed' && one.request !== null)!;
const draft = DEMO_ORDERS.find((one) => one.state === 'draft')!;
const at = (order: { id: string }) => `/orders/${order.id}`;
const pageTitled = (order: { number: string }) =>
  screen.findByRole('heading', {
    level: 2,
    name: words.orders.orderTitle.replace('{{number}}', order.number),
  });
const press = (name: string) => screen.findByRole('button', { name });
/** A phone's "Giao ngoài", where the foot's two presses are taken, is in "⋯". */
const outsideInMenu = async () => {
  await user.click(await press(words.person.moreActs));
  await user.click(await press(words.orders.outside));
};
const titled = new RegExp(`^${words.orders.outside}`);
const inWindow = async () => within(await screen.findByRole('dialog', { name: titled }));
const carrierName = () => screen.findByRole('combobox', { name: /Nhà vận chuyển/ });

const question = async () =>
  within(
    await screen.findByRole('dialog', {
      name: new RegExp(`^${words.orders.outsideDone}\\?`),
    }),
  );
/** The question's own press, which repeats the act. */
const yes = async () => (await question()).getByRole('button', { name: words.orders.outsideDone });

beforeEach(hideByWidthNow);

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

describe('the order page’s "Giao ngoài"', () => {
  it('finishes the order at the counter: a window with no choice made, whose main waits for one, then delivers it with no delivery note', async () => {
    atWidth('wide');
    const drawn = openApp(at(free), { as: LAN, language: 'vi' });
    await pageTitled(free);

    await user.click(await press(words.orders.outside));
    const dialog = await inWindow();
    expect(
      dialog.getByRole<HTMLButtonElement>('button', { name: words.orders.outsideCarrierMain })
        .disabled,
    ).toBe(true);
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCounter }));
    expect(dialog.getByText(words.orders.outsideCounterNote)).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCounterMain }));

    await waitFor(() => expect(drawn.api.sendOrderOutside).toHaveBeenCalledOnce());
    const [id, asked] = drawn.api.sendOrderOutside.mock.lastCall!;
    expect([id, typeof asked.version, asked.outside]).toEqual([
      free.id,
      'string',
      { how: 'counter' },
    ]);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: titled })).toBeNull());
    expect(screen.queryByRole('button', { name: words.orders.outside })).toBeNull();
    expect(screen.getByText(words.orders.outside, { selector: 'h3, h2, p, span' })).toBeTruthy();
    expect(screen.getByText(words.orders.outsideCounter)).toBeTruthy();
  });

  it('sends it with a carrier by name and code, says so in Thông tin, then confirms it delivered from the row', async () => {
    atWidth('wide');
    const drawn = openApp(at(free), { as: LAN, language: 'vi' });
    await pageTitled(free);

    await user.click(await press(words.orders.outside));
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
    const main = dialog.getByRole('button', { name: words.orders.outsideCarrierMain });
    expect((main as HTMLButtonElement).disabled).toBe(true);
    await user.type(await carrierName(), '  Giao Hàng Nhanh ');
    await user.type(dialog.getByRole('textbox', { name: words.orders.outsideCode }), 'GHN-1');
    await user.click(main);

    await waitFor(() => expect(drawn.api.sendOrderOutside).toHaveBeenCalledOnce());
    expect(drawn.api.sendOrderOutside.mock.lastCall![1].outside).toEqual({
      how: 'carrier',
      carrier: 'Giao Hàng Nhanh',
      code: 'GHN-1',
    });
    expect(await press(words.orders.outsideDone)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.orders.outside })).toBeNull();
    expect(screen.queryByRole('button', { name: words.orders.sendAgain })).toBeNull();
    expect(screen.getByText('Giao Hàng Nhanh')).toBeTruthy();
    expect(screen.getByText('GHN-1')).toBeTruthy();

    await user.click(await press(words.orders.outsideDone));
    // asked first: whom it was sent with, and that it cannot be taken back
    const asked = await question();
    expect(
      asked.getByText(words.orders.doneByCarrier.replace('{{carrier}}', 'Giao Hàng Nhanh')),
    ).toBeTruthy();
    expect(asked.getByText(words.orders.doneForGood)).toBeTruthy();
    expect(drawn.api.outsideDelivered).not.toHaveBeenCalled();
    await user.click(await yes());

    await waitFor(() => expect(drawn.api.outsideDelivered).toHaveBeenCalledOnce());
    expect(drawn.api.outsideDelivered.mock.lastCall![0]).toBe(free.id);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.orders.outsideDone })).toBeNull(),
    );
  });

  it('leaves the code out when none is typed, and a window closed by "Hủy" asks again from nothing chosen', async () => {
    atWidth('wide');
    const drawn = openApp(at(free), { as: LAN, language: 'vi' });
    await pageTitled(free);

    await user.click(await press(words.orders.outside));
    let dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCounter }));
    await user.click(dialog.getByRole('button', { name: words.parts.cancel }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: titled })).toBeNull());
    expect(drawn.api.sendOrderOutside).not.toHaveBeenCalled();

    await user.click(await press(words.orders.outside));
    dialog = await inWindow();
    expect(
      dialog.getByRole('radio', { name: words.orders.outsideCounter }).getAttribute('aria-checked'),
    ).toBe('false');
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
    await user.type(await carrierName(), 'Bưu điện');
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCarrierMain }));

    await waitFor(() => expect(drawn.api.sendOrderOutside).toHaveBeenCalledOnce());
    expect(drawn.api.sendOrderOutside.mock.lastCall![1].outside).toEqual({
      how: 'carrier',
      carrier: 'Bưu điện',
    });
  });

  it('sends nothing on Enter while no way is chosen or no carrier is named, and the planned day is no longer said once the order has left outside', async () => {
    atWidth('wide');
    const drawn = openApp(at(free), {
      as: LAN,
      language: 'vi',
      override: (spied, original) =>
        spied.sendOrderOutside.mockImplementation(async (id, asked) => {
          const answer = await original.sendOrderOutside(id, asked);
          // the order as a day's list that holds a planned day would keep it
          return answer.kind === 'done'
            ? {
                ...answer,
                doc: { ...answer.doc, record: { ...answer.doc.record, deliverOn: '2026-11-05' } },
              }
            : answer;
        }),
    });
    await pageTitled(free);
    await user.click(await press(words.orders.outside));
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
    const name = await carrierName();
    await user.type(name, '{Enter}');
    expect(drawn.api.sendOrderOutside).not.toHaveBeenCalled();
    await user.type(name, 'Bưu điện{Enter}');

    await waitFor(() => expect(drawn.api.sendOrderOutside).toHaveBeenCalledOnce());
    expect(await press(words.orders.outsideDone)).toBeTruthy();
    expect(screen.queryByText(new RegExp(words.orders.deliverOn))).toBeNull();
  });

  it('is a press of "⋯" on a phone, in a window the same', async () => {
    atWidth('phone');
    const drawn = openApp(at(free), { as: LAN, language: 'vi' });
    await pageTitled(free);

    await outsideInMenu();
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCounter }));
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCounterMain }));

    await waitFor(() => expect(drawn.api.sendOrderOutside).toHaveBeenCalledOnce());
  });

  it('is not offered on a draft, on an order with a delivery, nor to whoever may only see orders', async () => {
    atWidth('wide');
    openApp(at(draft), { as: LAN, language: 'vi' });
    await pageTitled(draft);
    expect(screen.queryByRole('button', { name: words.orders.outside })).toBeNull();
    document.body.innerHTML = '';

    openApp(at(given), { as: LAN, language: 'vi' });
    await pageTitled(given);
    expect(screen.queryByRole('button', { name: words.orders.outside })).toBeNull();
    document.body.innerHTML = '';

    openApp(at(free), { as: 'EMP-0004', language: 'vi' });
    await pageTitled(free);
    expect(screen.queryByRole('button', { name: words.orders.outside })).toBeNull();
  });

  it('says a refused hand-over is not allowed and a failed one could not be saved, in the window, and offers the newer order after a conflict', async () => {
    atWidth('wide');
    const choose = async () => {
      await user.click(await press(words.orders.outside));
      const dialog = await inWindow();
      await user.click(dialog.getByRole('radio', { name: words.orders.outsideCounter }));
      await user.click(dialog.getByRole('button', { name: words.orders.outsideCounterMain }));
      return dialog;
    };
    openApp(at(free), { as: LAN, language: 'vi', cue: 'sendOrderOutside:403' });
    await pageTitled(free);
    let dialog = await choose();
    expect((await dialog.findByRole('alert')).textContent).toContain(words.orders.outsideForbidden);
    document.body.innerHTML = '';

    openApp(at(free), { as: LAN, language: 'vi', cue: 'sendOrderOutside:503' });
    await pageTitled(free);
    dialog = await choose();
    expect((await dialog.findByRole('alert')).textContent).toContain(words.orders.outsideFailed);
    document.body.innerHTML = '';

    openApp(at(free), { as: LAN, language: 'vi', cue: 'sendOrderOutside:409' });
    await pageTitled(free);
    dialog = await choose();
    await user.click(await dialog.findByRole('button', { name: words.orders.showTheirs }));
    // the window stays with what was chosen, over their newer order, the refusal gone
    await waitFor(() => expect(dialog.queryByRole('alert')).toBeNull());
    expect(
      dialog.getByRole('radio', { name: words.orders.outsideCounter }).getAttribute('aria-checked'),
    ).toBe('true');
  });

  it('keeps the order at its step where the company holds no "Đã gửi" in the confirmed stage', async () => {
    atWidth('wide');
    const drawn = openApp(at(free), { as: LAN, language: 'vi' });
    await pageTitled(free);
    expect(
      await byRoot(drawn.device, () =>
        drawn.api.saveFlowSetup({
          line: {
            ...DEMO_WAREHOUSE_LINE,
            left: { note: DEMO_WAREHOUSE_LINE.left!.note },
            stock: { hold: 'confirmed', out: 'delivered' },
          },
          version: null,
        }),
      ),
    ).toBeTruthy();
    await user.click(await press(words.orders.outside));
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
    await user.type(await carrierName(), 'Bưu điện');
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCarrierMain }));

    await waitFor(() => expect(drawn.api.sendOrderOutside).toHaveBeenCalledOnce());
    const sent = await (drawn.api.sendOrderOutside.mock.results[0]?.value as Promise<OrderResult>);
    if (sent.kind !== 'done') throw new Error('the order was handed over');
    expect(sent.doc.record).toMatchObject({ state: 'confirmed', outside: { how: 'carrier' } });
    expect(sent.doc.record).not.toHaveProperty('status');
  });

  it('says a refused delivery is not allowed and a failed one could not be saved, and offers the newer order after a conflict; a second press while one is out is not sent', async () => {
    atWidth('wide');
    const sentOutside = {
      state: 'confirmed',
      outside: { how: 'carrier', carrier: 'GHN' },
    };
    const sendOut = async () => {
      await user.click(await press(words.orders.outside));
      const dialog = await inWindow();
      await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
      await user.type(await carrierName(), sentOutside.outside.carrier);
      await user.click(dialog.getByRole('button', { name: words.orders.outsideCarrierMain }));
      return await press(words.orders.outsideDone);
    };
    for (const [cue, said] of [
      ['outsideDelivered:403', words.orders.outsideForbidden],
      ['outsideDelivered:503', words.orders.outsideFailed],
    ] as const) {
      openApp(at(free), { as: LAN, language: 'vi', cue });
      await pageTitled(free);
      await user.click(await sendOut());
      await user.click(await yes());
      expect((await screen.findByRole('alert')).textContent).toContain(said);
      document.body.innerHTML = '';
    }

    openApp(at(free), { as: LAN, language: 'vi', cue: 'outsideDelivered:409' });
    await pageTitled(free);
    await user.click(await sendOut());
    await user.click(await yes());
    await user.click(await press(words.orders.showTheirs));
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.orders.showTheirs })).toBeNull(),
    );
    document.body.innerHTML = '';

    let answer: (() => void) | undefined;
    const drawn = openApp(at(free), {
      as: LAN,
      language: 'vi',
      override: (spied) =>
        spied.outsideDelivered.mockImplementationOnce(
          () =>
            new Promise((release) => {
              answer = () => release({ kind: 'conflict' } as never);
            }),
        ),
    });
    await pageTitled(free);
    await user.click(await sendOut());
    const finish = await yes();
    await user.click(finish);
    await user.click(finish);
    expect(drawn.api.outsideDelivered).toHaveBeenCalledOnce();
    answer?.();
    await user.click(await press(words.orders.showTheirs));
    expect(drawn.api.outsideDelivered).toHaveBeenCalledOnce();
  });

  it('mends the carrier and the code by the pencil beside each, offering the carriers already on the orders read, and draws no pencil once delivered nor to whoever may only see orders', async () => {
    atWidth('wide');
    const drawn = openApp(at(free), { as: LAN, language: 'vi' });
    await pageTitled(free);
    await user.click(await press(words.orders.outside));
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
    await user.type(await carrierName(), 'Bưu điện');
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCarrierMain }));

    // sent with no code: said, with its pencil
    expect(await screen.findByText(words.orders.noCode)).toBeTruthy();
    await user.click(await press(words.orders.changeCode));
    let window = within(await screen.findByRole('dialog', { name: words.orders.changeCode }));
    const save = () => window.getByRole<HTMLButtonElement>('button', { name: words.parts.save });
    expect(save().disabled).toBe(true);
    await user.type(
      window.getByRole('textbox', { name: words.orders.outsideCode }),
      ' VN-1 {Enter}',
    );
    expect(await screen.findByText('VN-1')).toBeTruthy();

    await user.click(await press(words.orders.changeCarrier));
    window = within(await screen.findByRole('dialog', { name: words.orders.changeCarrier }));
    const box = await carrierName();
    await user.clear(box);
    expect(save().disabled).toBe(true);
    await user.click(box);
    expect(await screen.findByRole('option', { name: 'Bưu điện', hidden: true })).toBeTruthy();
    await user.type(box, 'Chành xe');
    await user.click(save());
    expect(await screen.findByText('Chành xe')).toBeTruthy();
    expect(drawn.api.mendCarrier.mock.lastCall![1].outside).toEqual({
      how: 'carrier',
      carrier: 'Chành xe',
      code: 'VN-1',
    });

    await user.click(await press(words.orders.outsideDone));
    await user.click(await yes());
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: words.orders.changeCarrier })).toBeNull(),
    );
    expect(screen.queryByRole('button', { name: words.orders.changeCode })).toBeNull();
    document.body.innerHTML = '';

    openApp(at(free), { as: 'EMP-0004', language: 'vi' });
    await pageTitled(free);
    expect(screen.queryByRole('button', { name: words.orders.changeCarrier })).toBeNull();
  });

  it('mends a carrier on a phone from a sheet of the names used before, or by another name typed, by the key or by its press', async () => {
    atWidth('phone');
    const drawn = openApp(at(free), { as: LAN, language: 'vi' });
    await pageTitled(free);
    await outsideInMenu();
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
    // no name used yet: nothing to choose from, so it is typed on a phone too
    await user.type(await carrierName(), 'Bưu điện');
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCarrierMain }));

    const label = words.orders.outsideCarrierName;
    const mend = async () => {
      await user.click(await press(words.orders.changeCarrier));
      return within(await screen.findByRole('dialog', { name: words.orders.changeCarrier }));
    };
    const otherName = async () => {
      await user.click(await pressBox(label));
      await user.click(
        (await sheetOf(label)).getByRole('button', { name: words.orders.carrierOther }),
      );
      return (await sheetOf(label)).getByRole<HTMLInputElement>('textbox', { name: label });
    };
    const save = async (window: Awaited<ReturnType<typeof mend>>, carrier: string) => {
      await user.click(window.getByRole('button', { name: words.parts.save }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: words.orders.changeCarrier })).toBeNull(),
      );
      expect(drawn.api.mendCarrier.mock.lastCall![1].outside).toEqual({ how: 'carrier', carrier });
    };

    // a phone folds the order's way out under its own name
    await user.click(await screen.findByRole('button', { name: titled }));
    let window = await mend();
    let box = await otherName();
    expect(document.activeElement).toBe(box);
    expect(box.value).toBe('');
    await user.type(box, ' Chành xe {Enter}');
    expect((await pressBox(label)).textContent).toContain('Chành xe');
    await save(window, 'Chành xe');

    // the name it holds now is offered beside the older one, and another is finished by its press
    window = await mend();
    box = await otherName();
    await user.type(box, 'Xe nhà');
    await user.click((await sheetOf(label)).getByRole('button', { name: words.parts.done }));
    // a name typed and not yet used is there to be put right
    box = await otherName();
    expect(box.value).toBe('Xe nhà');
    await user.click((await sheetOf(label)).getByRole('button', { name: words.parts.done }));
    // chosen from the sheet, the name used before is taken whole
    await pickRow(user, label, 'Chành xe');
    expect((await pressBox(label)).textContent).toContain('Chành xe');
    box = await otherName();
    expect(box.value).toBe('');
    await user.type(box, 'Bưu điện{Enter}');
    await save(window, 'Bưu điện');

    await user.click(await press(words.orders.changeCode));
    expect(await screen.findByRole('dialog', { name: words.orders.changeCode })).toBeTruthy();
  });

  it('sends nothing on a question or a window left by "Hủy", keeps what was typed when a save fails, and shows the newer order after a conflict', async () => {
    atWidth('wide');
    const typeCode = async (cue?: string) => {
      const drawn = openApp(at(free), { as: LAN, language: 'vi', cue });
      await pageTitled(free);
      await user.click(await press(words.orders.outside));
      const dialog = await inWindow();
      await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
      await user.type(await carrierName(), 'Bưu điện');
      await user.click(dialog.getByRole('button', { name: words.orders.outsideCarrierMain }));
      await user.click(await press(words.orders.changeCode));
      const window = within(await screen.findByRole('dialog', { name: words.orders.changeCode }));
      await user.type(window.getByRole('textbox', { name: words.orders.outsideCode }), 'VN-2');
      return { drawn, window };
    };
    const gone = () =>
      waitFor(() =>
        expect(screen.queryByRole('dialog', { name: words.orders.changeCode })).toBeNull(),
      );

    const { drawn, window } = await typeCode('mendCarrier:503');
    await user.click(window.getByRole('button', { name: words.parts.save }));
    expect((await window.findByRole('alert')).textContent).toContain(words.orders.mendFailed);
    expect(
      window.getByRole<HTMLInputElement>('textbox', { name: words.orders.outsideCode }).value,
    ).toBe('VN-2');
    await user.click(window.getByRole('button', { name: words.parts.cancel }));
    await gone();

    await user.click(await press(words.orders.outsideDone));
    await user.click((await question()).getByRole('button', { name: words.parts.cancel }));
    expect(drawn.api.outsideDelivered).not.toHaveBeenCalled();
    document.body.innerHTML = '';

    const second = await typeCode('mendCarrier:409');
    await user.click(second.window.getByRole('button', { name: words.parts.save }));
    await user.click(await second.window.findByRole('button', { name: words.orders.showTheirs }));
    // the window stays with what was typed, the refusal gone
    await waitFor(() => expect(second.window.queryByRole('alert')).toBeNull());
    expect(
      second.window.getByRole<HTMLInputElement>('textbox', { name: words.orders.outsideCode })
        .value,
    ).toBe('VN-2');
  });

  it('sends nothing on Enter in the window that mends with nothing changed, nor on a question closed by Escape, and mends over an order no longer with the carrier', async () => {
    atWidth('wide');
    const drawn = openApp(at(free), {
      as: LAN,
      language: 'vi',
      override: (spied, original) =>
        spied.mendCarrier.mockImplementationOnce(async (id, request) => {
          // a colleague takes it back to a draft, and the hand-over with it
          await original.reopenOrder(id, { version: request.version });
          return original.mendCarrier(id, request);
        }),
    });
    await pageTitled(free);
    await user.click(await press(words.orders.outside));
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
    await user.type(await carrierName(), 'Bưu điện');
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCarrierMain }));

    await user.click(await press(words.orders.outsideDone));
    await question();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(drawn.api.outsideDelivered).not.toHaveBeenCalled();

    await user.click(await press(words.orders.changeCode));
    const window = within(await screen.findByRole('dialog', { name: words.orders.changeCode }));
    const code = window.getByRole('textbox', { name: words.orders.outsideCode });
    await user.type(code, '{Enter}');
    expect(drawn.api.mendCarrier).not.toHaveBeenCalled();
    await user.type(code, 'VN-9{Enter}');
    await user.click(await window.findByRole('button', { name: words.orders.showTheirs }));
    // theirs is shown: an order not yet handed over, with nothing to mend
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: words.orders.changeCode })).toBeNull(),
    );
    expect(screen.queryByRole('button', { name: words.orders.changeCode })).toBeNull();
  });

  it('draws a conflict that carries no newer order with nothing to read, in the window as under the row', async () => {
    atWidth('wide');
    openApp(at(free), {
      as: LAN,
      language: 'vi',
      override: (spied) =>
        spied.sendOrderOutside.mockImplementationOnce(() =>
          Promise.resolve({ kind: 'conflict' } as never),
        ),
    });
    await pageTitled(free);
    await user.click(await press(words.orders.outside));
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCounter }));
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCounterMain }));

    await user.click(await dialog.findByRole('button', { name: words.orders.showTheirs }));

    expect(await dialog.findByRole('button', { name: words.orders.showTheirs })).toBeTruthy();
  });

  it('shows where the driver would be on the orders list ("Giao ngoài · tại quầy", or the carrier’s name), on a phone’s row too, and finds the order by the carrier’s name or code', async () => {
    atWidth('wide');
    openApp(at(free), { as: LAN, language: 'vi' });
    await pageTitled(free);
    await user.click(await press(words.orders.outside));
    const dialog = await inWindow();
    await user.click(dialog.getByRole('radio', { name: words.orders.outsideCarrier }));
    await user.type(await carrierName(), 'Giao Hàng Nhanh');
    await user.type(dialog.getByRole('textbox', { name: words.orders.outsideCode }), 'GHN-77');
    await user.click(dialog.getByRole('button', { name: words.orders.outsideCarrierMain }));
    await press(words.orders.outsideDone);

    // the way back, not the menu's link of the same word
    await user.click(
      within(screen.getByRole('main')).getByRole('link', { name: words.orders.back }),
    );
    const row = (await screen.findByText(free.number)).closest('tr')!;
    expect(
      within(row).getByText(words.orders.outsideWith.replace('{{carrier}}', 'Giao Hàng Nhanh')),
    ).toBeTruthy();
    const search = await screen.findByRole('textbox', { name: words.staff.search });
    await user.type(search, 'GHN-77{Enter}');
    expect(await screen.findByText(free.number)).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.queryAllByRole('row').filter((row) => !row.hasAttribute('data-band')),
      ).toHaveLength(2),
    );
    await user.clear(search);
    await user.type(search, 'Nhanh{Enter}');
    await waitFor(() =>
      expect(
        screen.queryAllByRole('row').filter((row) => !row.hasAttribute('data-band')),
      ).toHaveLength(2),
    );
    await user.clear(search);
    await user.type(search, 'khong-co-nha-van-chuyen-nay{Enter}');
    await waitFor(() => expect(screen.queryByText(free.number)).toBeNull());
    document.body.innerHTML = '';

    atWidth('phone');
    openApp('/orders', {
      as: LAN,
      language: 'vi',
      override: (spied, original) => {
        // the order is handed over at the counter before the list reads its day
        const handed = (async () => {
          const copy = await original.ordersCopy(free.day, '');
          const held = copy.changed && copy.data.records.find((one) => one.record.id === free.id);
          return original.sendOrderOutside(free.id, {
            version: held ? held.v : '',
            outside: { how: 'counter' },
          });
        })();
        spied.ordersCopy.mockImplementation(async (day, version) => {
          await handed;
          return original.ordersCopy(day, version);
        });
      },
    });
    expect((await screen.findAllByText(new RegExp(words.orders.outsideAt))).length).toBeGreaterThan(
      0,
    );
  });
});
