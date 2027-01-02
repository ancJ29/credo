import type { Line } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { byRoot, openApp } from '../../../tests/open';
import { pressMenuAct } from '../../../tests/orderMenu';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

const vi = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const draft = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'draft' && one.lines.length > 0,
)!;
const [first, ...others] = draft.lines;
const act = (word: string) => ({ word: { vi: word, en: word }, act: { vi: word, en: word } });
const LINE: Line = {
  steps: [
    { key: 'found', ...act('Có hàng') },
    { key: 'short', aside: true, ...act('Thiếu hàng') },
    { key: 'counted', ...act('Đã kiểm') },
    { key: 'awaited', aside: true, ...act('Chờ hàng') },
  ],
  rest: 'awaited',
  count: 'found',
};

/** The draft confirmed and moved to the counting step, by a company that counts its goods. */
async function atCount(width: 'phone' | 'wide' = 'phone', line: Line = LINE) {
  atWidth(width);
  const drawn = openApp(`/orders/${draft.id}`, {
    language: 'vi',
    override: (_spied, original, device) =>
      void byRoot(device, () => original.saveFlowSetup({ line, version: null })),
  });
  await user.click(await screen.findByRole('button', { name: vi.orders.confirmAlone }));
  await user.click(await screen.findByRole('button', { name: 'Có hàng' }));
  const press = line.countAct?.vi ?? vi.orders.count;
  await user.click(await screen.findByRole('button', { name: press }));
  return drawn;
}

const inWindow = async () => within(await screen.findByRole('dialog'));
/** One product's place in the window, its box and its tick. */
const product = (dialog: Awaited<ReturnType<typeof inWindow>>, line: typeof first) => {
  const place = within(dialog.getByRole('region', { name: `${line.code} · ${line.name}` }));
  return { box: place.getByRole<HTMLInputElement>('textbox'), tick: place.getByRole('checkbox') };
};

// a test presses faster than a hand: a foot's second tap is held off
beforeEach(unhurried);

const said = (key: string, sum: string) => key.replace('{{sum}}', sum);
const one = `1 ${first.unit}`;

/** The first product lowered by one, every other ticked, and the count confirmed. */
async function countShort() {
  const dialog = await inWindow();
  const { box } = product(dialog, first);
  await user.clear(box);
  await user.type(box, String(first.quantity - 1));
  for (const line of others) await user.click(product(dialog, line).tick);
  await user.click(dialog.getByRole('button', { name: said(vi.orders.countDoneShort, one) }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
}

describe('the count of an order’s goods on a phone', () => {
  it('asks the customer’s answer of a short order, gives what is there, and offers another answer', async () => {
    const { api } = await atCount();
    await countShort();
    expect(await screen.findByText(said(vi.orders.shortOnly, one))).toBeTruthy();
    const there = new RegExp(`${first.quantity - 1}/${first.quantity}`, 'u');
    expect(screen.getAllByText(there).length).toBeGreaterThan(0);
    // counting again is in "⋯", the boxes as they were counted
    await pressMenuAct(user, vi.orders.countAgain);
    let dialog = await inWindow();
    expect(product(dialog, first).box.value).toBe(String(first.quantity - 1));
    await user.click(dialog.getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: vi.orders.shortChoose }));
    dialog = await inWindow();
    // nothing is chosen as it opens, and the press waits for a choice
    expect(
      dialog.getByRole<HTMLButtonElement>('button', { name: vi.orders.shortChoose }).disabled,
    ).toBe(true);
    const radios = dialog.getAllByRole<HTMLInputElement>('radio');
    expect(radios).toHaveLength(3);
    await user.click(radios[0]);
    const sum = radios[0].labels![0].textContent;
    await user.click(dialog.getByRole('button', { name: sum }));
    await waitFor(() => expect(api.answerShort).toHaveBeenCalledOnce());
    expect(api.answerShort.mock.calls[0][1]).toMatchObject({ answer: 'part' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(said(vi.orders.shortOnly, one))).toBeNull();
    await pressMenuAct(user, vi.orders.shortChange);
    dialog = await inWindow();
    expect(dialog.getAllByRole<HTMLInputElement>('radio')[0].checked).toBe(true);
    await user.click(dialog.getAllByRole('radio')[2]);
    await user.click(dialog.getByRole('button', { name: vi.orders.answerDrop }));
    await waitFor(() => expect(api.answerShort).toHaveBeenCalledTimes(2));
    // what was given up stands under the goods, and no amber is left
    expect(await screen.findByText(new RegExp(vi.orders.givenUp.split(':')[0], 'u'))).toBeTruthy();
  });

  it('says the company’s own words on the press, its window, the count again and the history', async () => {
    await atCount('phone', { ...LINE, countAct: { vi: 'Cân bánh', en: 'Weigh' } });
    const dialog = await inWindow();
    expect(dialog.getByText('Cân bánh')).toBeTruthy();
    await countShort();
    await pressMenuAct(user, vi.orders.countAgainOwn.replace('{{word}}', 'Cân bánh'));
    await user.click((await inWindow()).getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await pressMenuAct(user, vi.history.title);
    expect(await screen.findByText(/Cân bánh: Thiếu hàng/u)).toBeTruthy();
    expect(screen.queryByText(/Kiểm hàng/u)).toBeNull();
  });

  it('draws the shortage from 768 with the answer in the row', async () => {
    await atCount('wide');
    await countShort();
    expect(await screen.findByText(said(vi.orders.shortOnly, one))).toBeTruthy();
    expect(screen.getByRole('button', { name: vi.orders.shortChoose })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: vi.orders.shortChoose }));
    const dialog = await inWindow();
    await user.click(dialog.getAllByRole('radio')[1]);
    await user.click(dialog.getByRole('button', { name: vi.orders.answerWait }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findAllByText('Chờ hàng')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: vi.orders.shortChoose })).toBeNull();
  });

  it('closes the sheet with nothing done, and shows a newer order where the answer met one', async () => {
    const { api, device } = await atCount();
    await countShort();
    await user.click(await screen.findByRole('button', { name: vi.orders.shortChoose }));
    let dialog = await inWindow();
    await user.click(dialog.getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.answerShort).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: vi.orders.shortChoose }));
    dialog = await inWindow();
    // somebody else marks the order urgent meanwhile
    const read = await api.ordersCopy(DEMO_TODAY, '');
    if (!read.changed) throw new Error('a copy held at no version is sent');
    const theirs = read.data.records.find((one) => one.record.id === draft.id)!;
    await byRoot(device, () => api.markOrderUrgent(draft.id, { version: theirs.v, urgent: true }));
    await user.click(dialog.getAllByRole('radio')[1]);
    await user.click(dialog.getByRole('button', { name: vi.orders.answerWait }));
    await user.click(await dialog.findByRole('button', { name: vi.orders.showTheirs }));
    await waitFor(() => expect(dialog.queryByRole('alert')).toBeNull());
  });

  it('opens an order whose shortage names a product that is not in its lines', async () => {
    atWidth('phone');
    openApp(`/orders/${draft.id}`, {
      language: 'vi',
      override: (spied, original, device) => {
        void byRoot(device, () => original.saveFlowSetup({ line: LINE, version: null }));
        const short = [{ productId: 'gone', quantity: 1 }];
        const count = { at: 1, by: { id: null, name: 'Chủ' }, short };
        spied.ordersCopy.mockImplementation(async (day, version) => {
          const reply = await original.ordersCopy(day, version);
          if (!reply.changed) return reply;
          const records = reply.data.records.map((one) =>
            one.record.id === draft.id ? { ...one, record: { ...one.record, count } } : one,
          );
          return { ...reply, data: { ...reply.data, records } };
        });
      },
    });
    expect(await screen.findByRole('button', { name: vi.orders.confirmAlone })).toBeTruthy();
  });

  it('says the count and the answer in the history', async () => {
    await atCount();
    await countShort();
    await pressMenuAct(user, vi.history.title);
    let dialog = await inWindow();
    const counted = vi.history.order.counted.replace('{{word}}', 'Thiếu hàng');
    expect(await dialog.findByText(counted)).toBeTruthy();
    await user.click(dialog.getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(await screen.findByRole('button', { name: vi.orders.shortChoose }));
    dialog = await inWindow();
    await user.click(dialog.getAllByRole('radio')[0]);
    const chosen = dialog.getAllByRole<HTMLInputElement>('radio')[0].labels![0].textContent;
    await user.click(dialog.getByRole('button', { name: chosen }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await pressMenuAct(user, vi.history.title);
    dialog = await inWindow();
    expect(await dialog.findByText(vi.history.order.shortPart)).toBeTruthy();
  });

  it.each(['phone', 'wide'] as const)('marks the shortage on the %s list’s row', async (width) => {
    await atCount(width);
    await countShort();
    await user.click((await screen.findAllByRole('link', { name: vi.nav.orders }))[0]);
    expect((await screen.findAllByText(said(vi.orders.shortRow, one))).length).toBeGreaterThan(0);
  });

  it('says a refusal of the count', async () => {
    const { api } = await atCount();
    api.countOrder.mockRejectedValueOnce(new ApiError(403));
    const dialog = await inWindow();
    for (const line of draft.lines) await user.click(product(dialog, line).tick);
    await user.click(
      dialog.getByRole('button', {
        name: new RegExp(`^${vi.orders.countDone.split(' {{')[0]}`, 'u'),
      }),
    );
    expect((await screen.findAllByText(vi.orders.pressForbidden)).length).toBeGreaterThan(0);
  });

  it('asks nothing it cannot be answered: no press where nothing is there and nowhere to wait', async () => {
    const { rest: _rest, ...noRest } = LINE;
    // given from the packed step alone, so that no press stands at the foot at all
    await atCount('phone', { ...noRest, giveFrom: 'counted' });
    const dialog = await inWindow();
    for (const line of draft.lines) await user.clear(product(dialog, line).box);
    await user.click(
      dialog.getByRole('button', {
        name: new RegExp(`^${vi.orders.countDoneShort.split(' {{')[0]}`, 'u'),
      }),
    );
    const asked = vi.orders.shortOnly.replace('{{sum}}', '').trim().split(' ')[0];
    expect((await screen.findAllByText(new RegExp(`^${asked} .*\\.$`, 'u'))).length).toBe(1);
    expect(screen.queryByRole('button', { name: vi.orders.shortChoose })).toBeNull();
    expect(screen.queryByRole('button', { name: vi.orders.answerWait })).toBeNull();
  });

  it('waits at the press where nothing at all is there', async () => {
    const { api } = await atCount();
    const dialog = await inWindow();
    for (const line of draft.lines) {
      const { box } = product(dialog, line);
      await user.clear(box);
    }
    await user.click(
      dialog.getByRole('button', {
        name: new RegExp(`^${vi.orders.countDoneShort.split(' {{')[0]}`, 'u'),
      }),
    );
    await user.click(await screen.findByRole('button', { name: vi.orders.answerWait }));
    await waitFor(() => expect(api.answerShort).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('counts a product by itself as its figure is lowered, and keeps what was typed over a newer order', async () => {
    const { api, device } = await atCount();
    let dialog = await inWindow();
    const left = () => vi.orders.countLeft.replace('{{n}}', String(others.length + 1));
    expect(dialog.getByRole('button', { name: left() })).toBeTruthy();
    const { box, tick } = product(dialog, first);
    expect(box.value).toBe(String(first.quantity));
    expect((tick as HTMLInputElement).checked).toBe(false);
    // the foot's outlined press goes to the first product not counted
    await user.click(dialog.getByRole('button', { name: left() }));
    expect(document.activeElement).toBe(tick);
    await user.clear(box);
    await user.type(box, String(first.quantity - 1));
    expect((tick as HTMLInputElement).checked).toBe(true);
    expect(
      dialog.getByRole('checkbox', { name: vi.orders.countShort.replace('{{n}}', '1') }),
    ).toBeTruthy();
    // the window closed and opened again holds what was typed
    await user.click(dialog.getByRole('button', { name: vi.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(await screen.findByRole('button', { name: vi.orders.count }));
    dialog = await inWindow();
    expect(product(dialog, first).box.value).toBe(String(first.quantity - 1));

    for (const line of others) await user.click(product(dialog, line).tick);
    // somebody else counts meanwhile: the window stays with what was typed
    const read = await api.ordersCopy(DEMO_TODAY, '');
    if (!read.changed) throw new Error('a copy held at no version is sent');
    const theirs = read.data.records.find((one) => one.record.id === draft.id)!;
    await byRoot(device, () => api.countOrder(draft.id, { version: theirs.v, short: [] }));
    await user.click(
      dialog.getByRole('button', {
        name: vi.orders.countDoneShort.replace('{{sum}}', `1 ${first.unit}`),
      }),
    );
    await user.click(await dialog.findByRole('button', { name: vi.orders.showTheirs }));
    await waitFor(() => expect(dialog.queryByRole('alert')).toBeNull());
    expect(product(dialog, first).box.value).toBe(String(first.quantity - 1));
  });
});
