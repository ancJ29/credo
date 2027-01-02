import { MEMO_DELETE_MS, MEMOS_MAX, type OrderMemo } from '@credo/shared';
import { DEMO_CONFIG, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pressMenuAct } from '../../tests/orderMenu';
import { byRoot, openApp, person, type Spied } from '../../tests/open';
import { SLOW } from '../../tests/wait';
import { unhurried } from '../../tests/taps';
import { atWidth, hideByWidthNow, type Width } from '../../tests/width';
import { type Api, ApiError } from '../api';
import type { DeviceStore } from '../device';
import { createFakeApi } from '../fake';
import { DICTIONARIES } from '../i18n';
import { newId } from '../ids';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const OFFICE = 'EMP-0001';
const confirmed = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'confirmed')!;
const draft = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'draft')!;

beforeEach(() => hideByWidthNow());
afterEach(() => {
  vi.useRealTimers();
});

const TICKED = { ...DEMO_CONFIG, orderMemos: true };

/** A company that ticked the setting, or not. */
const ticked =
  (on = true) =>
  (_spied: Spied, original: Api, device: DeviceStore) => {
    if (on) void byRoot(device, () => original.saveConfig(TICKED, 'v1'));
  };

const open = (path: string, width: Width, setting: ReturnType<typeof ticked>) => {
  atWidth(width);
  return openApp(path, { as: OFFICE, language: 'vi', override: setting });
};

/** The order's page, at its tab of memos. */
async function opened({
  id = confirmed.id,
  on = true,
  width = 'phone',
}: { id?: string; on?: boolean; width?: Width } = {}) {
  let fake!: Api;
  const app = open(`/orders/${id}?tab=memos`, width, (spied, original, device) => {
    fake = original;
    ticked(on)(spied, original, device);
  });
  await screen.findByRole('tablist', {}, SLOW);
  return { ...app, original: fake };
}

const box = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: words.memos.write });
const save = () => screen.getByRole('button', { name: words.memos.save });
const bins = () => screen.queryAllByRole('button', { name: words.memos.remove });
const sent = (api: Spied) => api.addOrderMemo.mock.calls.map((call) => call[1]);

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

describe('the box of an order’s memos', () => {
  it('writes a memo, which stands under it with its bin, and counts it on the tab', async () => {
    const { api } = await opened();
    expect(await screen.findByText(words.memos.none)).toBeTruthy();
    expect((save() as HTMLButtonElement).disabled).toBe(true);

    await user.type(await box(), 'Thiếu 2 áo{Enter}đen');
    await user.click(save());

    await waitFor(async () => expect((await box()).value).toBe(''));
    expect(screen.getByText(/Thiếu 2 áo/)).toBeTruthy();
    expect(bins()).toHaveLength(1);
    expect(screen.getByRole('tab', { name: new RegExp(`^${words.memos.tab} ?1$`) })).toBeTruthy();
    expect(sent(api).map((memo) => memo.text)).toEqual(['Thiếu 2 áo\nđen']);

    // who and when first, the bin at that line's end, then the words
    const follows = (before: Node, after: Node) =>
      Boolean(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING);
    const who = screen.getAllByText(person(OFFICE).name, { exact: false }).at(-1)!;
    expect(follows(who, bins()[0])).toBe(true);
    expect(follows(bins()[0], screen.getByText(/Thiếu 2 áo/))).toBe(true);

    // a line between two memos, none above the first
    const lines = () => within(screen.getByRole('tabpanel')).queryAllByRole('separator');
    expect(lines()).toHaveLength(0);
    await user.type(await box(), 'đủ rồi');
    await user.click(save());
    await waitFor(() => expect(bins()).toHaveLength(2));
    expect(lines()).toHaveLength(1);
    expect(follows(screen.getByText('đủ rồi'), lines()[0])).toBe(true);
    expect(follows(lines()[0], screen.getByText(/Thiếu 2 áo/))).toBe(true);
  });

  it('keeps the words of a save that failed, the same memo pressed again and a new one once changed', async () => {
    const { api } = await opened();
    api.addOrderMemo.mockRejectedValueOnce(new ApiError(null));
    api.addOrderMemo.mockRejectedValueOnce(new ApiError(null));
    await user.type(await box(), 'kho báo chiều');
    await user.click(save());
    expect(await screen.findByText(words.memos.failed)).toBeTruthy();
    // another tab and back: the words stand
    await user.click(screen.getByRole('tab', { name: words.orders.tabInfo }));
    await user.click(screen.getByRole('tab', { name: words.memos.tab }));
    expect((await box()).value).toBe('kho báo chiều');

    await user.click(save());
    await screen.findByText(words.memos.failed);
    await user.type(await box(), ' có');
    await user.click(save());

    await waitFor(async () => expect((await box()).value).toBe(''));
    const [first, again, changed] = sent(api);
    expect(again.id).toBe(first.id);
    expect(changed.id).not.toBe(first.id);
    expect(bins()).toHaveLength(1);
  });

  it('empties where the memo under its id comes with the copy, its answer lost', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { api, original } = await opened();
    api.addOrderMemo.mockImplementationOnce(async (id, request) => {
      await original.addOrderMemo(id, request);
      throw new ApiError(null);
    });
    await user.type(await box(), 'đã ghi');
    await user.click(save());
    await screen.findByText(words.memos.failed);

    // the app's ask of each minute brings it
    await act(() => vi.advanceTimersByTimeAsync(61_000));

    await waitFor(async () => expect((await box()).value).toBe(''));
  });

  it.each([
    ['ahead', 3_600_000],
    ['behind', -3_600_000],
  ])(
    'takes the bin away 5 minutes after, on a phone whose clock is %s of the server’s',
    async (_name, wrong) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      // the server's clock is the phone's less what the phone is wrong by
      const { api, original } = await opened();
      api.addOrderMemo.mockImplementation(async (id, request) => {
        const done = await original.addOrderMemo(id, request);
        if (done.kind !== 'done') return done;
        const memos = done.doc.memos!.map((memo) => ({ ...memo, at: memo.at - wrong }));
        return { ...done, doc: { ...done.doc, memos } };
      });
      await user.type(await box(), 'x');
      await user.click(save());
      await waitFor(() => expect(bins()).toHaveLength(1));

      await act(() => vi.advanceTimersByTimeAsync(MEMO_DELETE_MS - 5000));
      expect(bins()).toHaveLength(1);
      await act(() => vi.advanceTimersByTimeAsync(6000));
      expect(bins()).toHaveLength(0);
    },
  );

  it('asks before it deletes, with the words, and offers only the way out once it is too late', async () => {
    const { api } = await opened();
    await user.type(await box(), 'xóa đi');
    await user.click(save());
    await waitFor(() => expect(bins()).toHaveLength(1));
    await user.click(bins()[0]);
    const asked = await screen.findByRole('dialog', { name: words.memos.removeAsk });
    expect(within(asked).getByText('xóa đi')).toBeTruthy();
    const last = () => within(asked).getByRole('button', { name: words.setup.remove });
    api.deleteOrderMemo.mockRejectedValueOnce(new ApiError(null));
    await user.click(last());
    expect(await within(asked).findByText(words.memos.removeFailed)).toBeTruthy();

    await user.click(last());

    expect(await screen.findByText(words.memos.none)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await pressMenuAct(user, words.history.title);
    expect(await screen.findByText(words.history.by.orderMemoDelete, {}, SLOW)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.type(await box(), 'trễ rồi');
    await user.click(save());
    await waitFor(() => expect(bins()).toHaveLength(1));
    await user.click(bins()[0]);
    const late = await screen.findByRole('dialog', { name: words.memos.removeAsk });
    api.deleteOrderMemo.mockRejectedValueOnce(new ApiError(400, true, null, 'memo-late'));
    await user.click(within(late).getByRole('button', { name: words.setup.remove }));

    expect(await within(late).findByText(words.memos.late)).toBeTruthy();
    expect(within(late).queryByRole('button', { name: words.setup.remove })).toBeNull();
    expect(within(late).queryByRole('button', { name: words.parts.cancel })).toBeNull();
    // the foot's press, beside the title's ✕ of the same name
    await user.click(within(late).getAllByRole('button', { name: words.parts.close }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says the company turned memos off meanwhile', async () => {
    const { api } = await opened();
    api.addOrderMemo.mockRejectedValueOnce(new ApiError(400, true, null, 'memos-off'));
    await user.type(await box(), 'x');
    await user.click(save());

    expect(await screen.findByText(words.memos.off)).toBeTruthy();
  });
});

describe('an order’s memos from 768', () => {
  it('stand in their tab, the writer’s name a link, the question closed with nothing deleted', async () => {
    const { api } = await opened({ width: 'wide' });
    await user.type(await box(), 'x');
    await user.click(save());
    await waitFor(() => expect(bins()).toHaveLength(1));
    expect(screen.getByRole('link', { name: person(OFFICE).name })).toBeTruthy();

    await user.click(bins()[0]);
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: words.parts.cancel }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(bins()[0]);
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    expect(api.deleteOrderMemo).not.toHaveBeenCalled();
    expect(bins()).toHaveLength(1);
  });

  it('are written by an owner with no person, and say when the order holds the most', async () => {
    let fake!: Api;
    atWidth('wide');
    openApp(`/orders/${confirmed.id}?tab=memos`, {
      language: 'vi',
      override: (spied, original, device) => {
        fake = original;
        ticked()(spied, original, device);
      },
    });
    await user.type(await screen.findByRole('textbox', { name: words.memos.write }, SLOW), 'x');
    await user.click(save());
    await waitFor(() => expect(bins()).toHaveLength(1));
    for (let n = 1; n < MEMOS_MAX; n += 1) {
      await fake.addOrderMemo(confirmed.id, { id: newId(), text: `${n}` });
    }
    await user.type(await box(), 'y');
    await user.click(save());

    expect(await screen.findByText(words.memos.full)).toBeTruthy();
  });
});

describe('a company that keeps no memos', () => {
  it.each(['phone', 'wide'] as const)('draws no tab and asks nothing, %s', async (width) => {
    const { api } = open(`/orders/${confirmed.id}?tab=memos`, width, ticked(false));

    // from 768 the history is a tab beside the goods; a phone then has its one page and no tab
    if (width === 'wide') {
      expect(await screen.findByRole('tab', { name: words.history.title })).toBeTruthy();
    } else {
      await screen.findByRole('heading', { level: 3, name: words.orders.lines }, SLOW);
      expect(screen.queryByRole('tab')).toBeNull();
    }
    expect(screen.queryByRole('tab', { name: words.memos.tab })).toBeNull();
    expect(screen.queryByRole('textbox', { name: words.memos.write })).toBeNull();
    expect(api.addOrderMemo).not.toHaveBeenCalled();
  });

  it('shows the memos an order holds already, to read, with no box', async () => {
    const memo: OrderMemo = {
      id: '01JABCDEFGHJKMNPQRSTVWXYZ0',
      at: 0,
      by: { id: null, code: null, name: 'Lê Quốc Bảo' },
      text: 'Đổi 10 cái đỏ',
    };
    open(`/orders/${confirmed.id}?tab=memos`, 'phone', (spied, original) => {
      spied.ordersCopy.mockImplementation(async (day, version) => {
        const reply = await original.ordersCopy(day, version);
        if (!reply.changed) return reply;
        const records = reply.data.records.map((one) =>
          one.record.id === confirmed.id ? { ...one, memos: [memo] } : one,
        );
        return { ...reply, data: { ...reply.data, records } };
      });
    });

    expect(await screen.findByText('Đổi 10 cái đỏ')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: words.memos.write })).toBeNull();
    expect(bins()).toHaveLength(0);
  });
});

describe('an order that holds the most memos', () => {
  it('says so in place of the box', async () => {
    open(`/orders/${confirmed.id}?tab=memos`, 'phone', (spied, original, device) => {
      ticked()(spied, original, device);
      spied.ordersCopy.mockImplementation(async (day, version) => {
        const reply = await original.ordersCopy(day, version);
        if (!reply.changed) return reply;
        const memos = Array.from({ length: MEMOS_MAX }, (_, n) => ({
          id: newId(),
          at: n,
          by: { id: null, code: null, name: 'Lê Quốc Bảo' },
          text: `ghi chú ${n}`,
        }));
        const records = reply.data.records.map((one) =>
          one.record.id === confirmed.id ? { ...one, memos } : one,
        );
        return { ...reply, data: { ...reply.data, records } };
      });
    });

    expect(await screen.findByText(words.memos.full, {}, SLOW)).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: words.memos.write })).toBeNull();
  });
});

describe('the quick view of an order', () => {
  it('says its memos, to read', async () => {
    let fake!: Api;
    open('/orders', 'wide', (spied, original, device) => {
      fake = original;
      ticked()(spied, original, device);
      spied.ordersCopy.mockImplementation(async (day, version) => {
        const reply = await fake.ordersCopy(day, version);
        if (!reply.changed) return reply;
        const records = reply.data.records.map((one) =>
          one.record.id === confirmed.id
            ? {
                ...one,
                memos: [
                  {
                    id: newId(),
                    at: 0,
                    by: { id: null, code: null, name: 'Lê Quốc Bảo' },
                    text: 'Đổi 10 cái đỏ',
                  },
                ],
              }
            : one,
        );
        return { ...reply, data: { ...reply.data, records } };
      });
    });

    await user.click(await screen.findByText(confirmed.number, {}, SLOW));

    const view = await screen.findByRole('dialog');
    expect(within(view).getByRole('heading', { name: words.memos.title })).toBeTruthy();
    expect(within(view).getByText('Đổi 10 cái đỏ')).toBeTruthy();
    expect(within(view).queryByRole('button', { name: words.memos.remove })).toBeNull();
  });
});

describe('a draft whose form is open from 768', () => {
  it('has its memos in a card under the form, outside it', async () => {
    open(`/orders/${draft.id}`, 'wide', ticked());

    const memos = await screen.findByRole('textbox', { name: words.memos.write }, SLOW);

    expect(screen.getByRole('heading', { name: words.memos.title })).toBeTruthy();
    expect(memos.closest('form')).toBeNull();
    expect(screen.queryByRole('tab', { name: words.memos.tab })).toBeNull();
  });
});

describe('the fake’s memos', () => {
  const WRITER = `fake.session.${person(OFFICE).id}`;
  const answered = async (call: Promise<unknown>) =>
    await call.then(
      () => 'answered',
      (error: unknown) => (error instanceof ApiError ? (error.detail ?? error.status) : error),
    );

  /** The fake, its device signed in as anyone in turn, its clock moved by hand. */
  async function shop() {
    let held = 'fake.session';
    let time = 1_000_000;
    const api = createFakeApi({
      device: { authId: () => held, operatorAuthId: () => null },
      cue: null,
      now: () => time,
    });
    await api.saveConfig(TICKED, 'v1');
    const as = (handle: string) => (held = handle);
    as(WRITER);
    const write = (id = newId()) => api.addOrderMemo(confirmed.id, { id, text: 'x' });
    const memos = async () => {
      const day = await api.ordersCopy(DEMO_TODAY, '');
      if (!day.changed) throw new Error('no copy');
      return day.data.records.find(({ record }) => record.id === confirmed.id)!.memos;
    };
    const later = (ms: number) => (time += ms);
    return { api, as, write, memos, later };
  }

  it('refuses as the server does, and keeps one memo a press', async () => {
    const { api, as, write, memos, later } = await shop();
    const id = newId();
    await write(id);
    await write(id);
    expect(await memos()).toHaveLength(1);
    as('fake.session');
    expect(await answered(api.deleteOrderMemo(confirmed.id, id))).toBe(403);
    as(WRITER);
    later(MEMO_DELETE_MS + 1);
    expect(await answered(api.deleteOrderMemo(confirmed.id, id))).toBe('memo-late');
    expect(await answered(api.deleteOrderMemo(confirmed.id, newId()))).toBe('answered');
    expect(await answered(api.addOrderMemo(confirmed.id, { id: newId(), text: ' ' }))).toBe(400);
    for (let n = 1; n < MEMOS_MAX; n += 1) await write();
    expect(await answered(write())).toBe('memos-full');
    as('fake.session');
    await api.saveConfig(DEMO_CONFIG, 'v2');
    expect(await answered(write())).toBe('memos-off');
  });

  it('leaves no field on an order whose last memo went, and sends a driver none', async () => {
    const { api, as, write, memos } = await shop();
    const id = newId();
    await write(id);
    as(`fake.session.${person('EMP-0005').id}`);
    expect(await answered(write())).toBe(403);
    as(WRITER);
    await api.deleteOrderMemo(confirmed.id, id);
    expect(await memos()).toBeUndefined();
  });
});
