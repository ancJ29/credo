import {
  addDays,
  CANCEL_REASON_MAX,
  NOTE_MAX,
  type Order,
  ORDER_BEHIND_DAYS,
  type OrderDoc,
  PAGE_BEHIND,
  type Payment,
  type UserView,
} from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { type Api, ApiError } from '../api';
import { DICTIONARIES } from '../i18n';
import type { PageProps } from '../page';
import { OrderPayments, PaymentTag } from './OrderPayments';

const words = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const BY = { id: null, code: null, name: 'Lan' };
// The data set's first confirmed order holds payments (the demo is as the stack's seed leaves it); these tests start from one that holds none.
const { payments: _paid, ...confirmed } = DEMO_ORDERS.find((one) => one.state === 'confirmed')!;
const TOTAL = 1_000_000;
const ID = '01JABCDEFGHJKMNPQRSTVWXYZ0';

const payment = (patch: Partial<Payment> = {}): Payment => ({
  id: ID,
  amount: 400_000,
  day: DEMO_TODAY,
  method: 'transfer',
  by: BY,
  at: 1,
  ...patch,
});
const orderOf = (patch: Partial<Order> = {}): OrderDoc => ({
  v: 'V1',
  record: { ...confirmed, total: TOTAL, ...patch },
});
const asUser = (...ticked: string[]): UserView => ({
  name: 'Lan',
  root: false,
  permissions: Object.fromEntries(ticked.map((id) => [id, true])),
});
const CASHIER = asUser('orders.canView', 'prices.canView', 'payments.canEdit');

function drawn(
  doc: OrderDoc,
  { as = CASHIER, api = {} }: { as?: UserView; api?: Partial<Api> } = {},
) {
  const page = {
    api,
    user: as,
    onSignedOut: vi.fn(),
    onForbidden: vi.fn(),
    today: () => DEMO_TODAY,
  } as unknown as PageProps;
  return { page, ...draw(<OrderPayments page={page} doc={doc} />, 'vi') };
}
const saved = (payments: Payment[], patch: Partial<Order> = {}) =>
  ({
    kind: 'done',
    doc: { ...orderOf({ payments, ...patch }), copy: { before: 'a', after: 'b' }, request: null },
  }) as never;
const dialog = () => screen.findByRole('dialog');
const money = (amount: number) =>
  words.orders.money.replace('{{amount}}', new Intl.NumberFormat('vi').format(amount));

describe('the tag of an order’s payment state', () => {
  it('says the state an order was sent in place of its sums, with no total in it', () => {
    for (const state of ['unpaid', 'partial', 'paid'] as const) {
      const { total: _total, ...bare } = confirmed;
      const view = draw(<PaymentTag order={{ ...bare, state: 'draft', paid: state }} />, 'vi');
      expect(screen.getByText(words.payments.state[state])).toBeTruthy();
      view.unmount();
    }
  });

  it('says unpaid, part paid and paid in their words, on a confirmed or fulfilled order or any that holds a payment, and nothing on a draft', () => {
    const tag = (order: Partial<Order>) =>
      draw(<PaymentTag order={{ ...confirmed, total: TOTAL, ...order }} />, 'vi');
    tag({});
    expect(screen.getByText(words.payments.state.unpaid)).toBeTruthy();
    document.body.innerHTML = '';
    tag({ payments: [payment()] });
    expect(screen.getByText(words.payments.state.partial)).toBeTruthy();
    document.body.innerHTML = '';
    tag({ state: 'fulfilled', payments: [payment({ amount: TOTAL })] });
    expect(screen.getByText(words.payments.state.paid)).toBeTruthy();
    document.body.innerHTML = '';
    tag({ state: 'draft' });
    expect(document.querySelector('.mantine-Badge-root')).toBeNull();
  });
});

describe('an order’s payment section', () => {
  it('says what was taken and what is left, a row a payment with its day, how, who and note, and a cancelled one struck with who cancelled it and why', () => {
    drawn(
      orderOf({
        payments: [
          payment({ note: 'đợt đầu' }),
          payment({
            id: 'B',
            amount: 100_000,
            method: 'cash',
            from: { id: confirmed.request?.id ?? 'x', number: 'GH-261220-001' },
          }),
          payment({
            id: 'C',
            amount: 50_000,
            cancelled: { at: 2, by: { ...BY, name: 'Hà' }, reason: 'nhập nhầm' },
          }),
          payment({ id: 'D', amount: 20_000, cancelled: { at: 3, by: BY } }),
        ],
      }),
    );

    expect(
      screen.getByText(
        words.payments.summary
          .replace('{{paid}}', money(500_000))
          .replace('{{left}}', money(500_000)),
      ),
    ).toBeTruthy();
    const rows = screen.getAllByTestId('payment');
    expect(rows).toHaveLength(4);
    expect(rows[0].textContent).toContain(words.payments.transfer);
    expect(rows[0].textContent).toContain('đợt đầu');
    expect(rows[0].textContent).toContain(words.payments.byWho.replace('{{name}}', 'Lan'));
    expect(rows[1].textContent).toContain(
      words.payments.fromClose.replace('{{number}}', 'GH-261220-001'),
    );
    expect(rows[2].textContent).toContain(
      `${words.payments.cancelledBy.replace('{{name}}', 'Hà')} · nhập nhầm`,
    );
    expect(rows[3].textContent).toContain(words.payments.cancelledBy.replace('{{name}}', 'Lan'));
    // only a payment not cancelled is offered its cancel
    expect(screen.getAllByRole('button', { name: words.payments.cancel })).toHaveLength(2);
  });

  it('says taken over where the payments pass the total, and the order cancelled with what was taken', () => {
    const over = drawn(orderOf({ payments: [payment({ amount: 1_200_000 })] }));
    expect(
      screen.getByText(
        words.payments.summaryOver
          .replace('{{paid}}', money(1_200_000))
          .replace('{{total}}', money(TOTAL))
          .replace('{{over}}', money(200_000)),
      ),
    ).toBeTruthy();
    // nothing is left to take: no press to record
    expect(screen.queryByRole('button', { name: words.payments.record })).toBeNull();
    over.unmount();

    drawn(orderOf({ state: 'cancelled', payments: [payment()] }));
    expect(
      screen.getByText(words.payments.cancelledOrder.replace('{{paid}}', money(400_000))),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.payments.record })).toBeNull();
  });

  it('says what is left alone while nothing is taken, and draws nothing for a draft with no payment or for whoever sees no prices', () => {
    drawn(orderOf());
    expect(screen.getByText(words.payments.left.replace('{{left}}', money(TOTAL)))).toBeTruthy();
    expect(screen.queryByTestId('payment')).toBeNull();
    document.body.innerHTML = '';

    const draft = drawn(orderOf({ state: 'draft' }));
    expect(screen.queryByText(words.payments.title)).toBeNull();
    draft.unmount();

    drawn(orderOf({ payments: [payment()] }), {
      as: asUser('orders.canView', 'payments.canEdit'),
    });
    expect(screen.queryByText(words.payments.title)).toBeNull();
  });

  it('offers no press to record or cancel to whoever lacks the payment right', () => {
    drawn(orderOf({ payments: [payment()] }), { as: asUser('orders.canView', 'prices.canView') });

    expect(screen.getByText(words.payments.title)).toBeTruthy();
    expect(screen.queryByRole('button', { name: words.payments.record })).toBeNull();
    expect(screen.queryByRole('button', { name: words.payments.cancel })).toBeNull();
  });

  it('records what is left by default, in cash, today, naming a payment id it makes once, and puts the order the answer holds', async () => {
    const recordPayment = vi.fn(() => Promise.resolve(saved([payment({ amount: TOTAL })])));
    drawn(orderOf(), { api: { recordPayment } });

    await user.click(screen.getByRole('button', { name: words.payments.record }));
    const window = within(await dialog());
    const amount = window.getByRole('textbox', { name: words.payments.amount });
    expect((amount as HTMLInputElement).value).toBe(String(TOTAL));
    await user.click(window.getByRole('button', { name: words.payments.record }));

    await waitFor(() => expect(recordPayment).toHaveBeenCalledOnce());
    const [id, request] = recordPayment.mock.calls[0] as unknown as [
      string,
      Record<string, unknown>,
    ];
    expect(id).toBe(confirmed.id);
    expect(request).toMatchObject({
      amount: TOTAL,
      day: DEMO_TODAY,
      method: 'cash',
    });
    expect(request['id']).toMatch(/^[0-9A-Z]{26}$/);
    expect(request).not.toHaveProperty('note');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('takes the amount, how and the note typed, refuses an amount that is no whole sum up to what is left, and sends the same payment id on a press again', async () => {
    const recordPayment = vi
      .fn<Api['recordPayment']>()
      .mockRejectedValueOnce(new ApiError(503, true))
      .mockResolvedValue(saved([payment({ amount: 500_000 })]));
    drawn(orderOf(), { api: { recordPayment } });
    await user.click(screen.getByRole('button', { name: words.payments.record }));
    const window = within(await dialog());
    const amount = window.getByRole('textbox', { name: words.payments.amount });

    for (const bad of ['abc', '0', String(TOTAL + 1), '']) {
      await user.clear(amount);
      if (bad !== '') await user.type(amount, bad);
      // a submit the browser would not make (the main act is disabled) is still no payment
      fireEvent.submit(amount.closest('form')!);
      expect(
        window.getByRole('button', { name: words.payments.record, hidden: true }),
      ).toHaveProperty('disabled', true);
      expect(
        window.getByText(words.payments.amountBad.replace('{{left}}', money(TOTAL))),
      ).toBeTruthy();
    }
    await user.clear(amount);
    await user.type(amount, '500.000');
    // Enter in a box presses the main act, which waits for a day and an amount
    await user.clear(window.getByRole('textbox', { name: words.payments.day }));
    fireEvent.submit(amount.closest('form')!);
    expect(recordPayment).not.toHaveBeenCalled();
    const yesterday = addDays(DEMO_TODAY, -1).split('-').reverse().join('/');
    await user.type(window.getByRole('textbox', { name: words.payments.day }), yesterday);
    await user.tab();
    await user.click(window.getByRole('radio', { name: words.payments.transfer }));
    await user.type(window.getByRole('textbox', { name: words.payments.note }), '  chuyển khoản  ');
    await user.click(window.getByRole('button', { name: words.payments.record }));

    expect(await window.findByText(words.payments.failed)).toBeTruthy();
    await user.click(window.getByRole('button', { name: words.payments.record }));
    await waitFor(() => expect(recordPayment).toHaveBeenCalledTimes(2));
    const [first, second] = recordPayment.mock.calls.map((call) => call[1]);
    expect(first).toEqual(second);
    expect(second).toMatchObject({
      amount: 500_000,
      day: addDays(DEMO_TODAY, -1),
      method: 'transfer',
      note: 'chuyển khoản',
    });
  });

  it('refuses on the day box a day further back than the server takes, with its words, and the record cannot be pressed', async () => {
    const recordPayment = vi.fn<Api['recordPayment']>();
    drawn(orderOf(), { api: { recordPayment } });
    await user.click(screen.getByRole('button', { name: words.payments.record }));
    const window = within(await dialog());
    const day = window.getByRole('textbox', { name: words.payments.day });
    const inBox = (back: number) => addDays(DEMO_TODAY, -back).split('-').reverse().join('/');

    await user.clear(day);
    await user.type(day, inBox(ORDER_BEHIND_DAYS + 1));
    await user.tab();

    expect(
      window.getByText(
        words.fields.beforeDay
          .replaceAll('{{typed}}', inBox(ORDER_BEHIND_DAYS + 1))
          .replaceAll('{{day}}', inBox(ORDER_BEHIND_DAYS)),
      ),
    ).toBeTruthy();
    expect(window.getByRole('button', { name: words.payments.record })).toHaveProperty(
      'disabled',
      true,
    );
    expect(recordPayment).not.toHaveBeenCalled();
  });

  it('holds the note and a cancel’s reason to the most letters the server takes', async () => {
    drawn(orderOf({ payments: [payment()] }));
    const boundOf = (name: string) =>
      screen.getByRole<HTMLInputElement>('textbox', { name }).maxLength;

    await user.click(screen.getByRole('button', { name: words.payments.record }));
    await dialog();
    expect(boundOf(words.payments.note)).toBe(NOTE_MAX);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: words.payments.cancel }));
    await dialog();
    expect(boundOf(words.payments.cancelReason)).toBe(CANCEL_REASON_MAX);
  });

  it('says a refused record is not allowed and offers the newer order after a conflict, which closes the window', async () => {
    const recordPayment = vi
      .fn<Api['recordPayment']>()
      .mockRejectedValueOnce(new ApiError(403, true))
      .mockResolvedValueOnce({ kind: 'conflict', current: orderOf() });
    const { page } = drawn(orderOf(), { api: { recordPayment } });
    await user.click(screen.getByRole('button', { name: words.payments.record }));
    const window = within(await dialog());
    await user.click(window.getByRole('button', { name: words.payments.record }));
    expect(await window.findByText(words.payments.forbidden)).toBeTruthy();
    expect(page.onForbidden).toHaveBeenCalled();

    await user.click(window.getByRole('button', { name: words.payments.record }));
    await user.click(await window.findByRole('button', { name: words.payments.reload }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('cancels a payment with the reason typed, or none, and puts the order the answer holds; a refusal and a conflict are said', async () => {
    const cancelPayment = vi
      .fn<Api['cancelPayment']>()
      .mockRejectedValueOnce(new ApiError(503, true))
      .mockResolvedValueOnce({ kind: 'conflict', current: orderOf() })
      .mockResolvedValueOnce(saved([payment({ cancelled: { at: 2, by: BY } })]))
      .mockResolvedValue(saved([payment({ cancelled: { at: 2, by: BY } })]));
    drawn(orderOf({ payments: [payment()] }), { api: { cancelPayment } });

    await user.click(screen.getByRole('button', { name: words.payments.cancel }));
    let window = within(await dialog());
    await user.click(window.getByRole('button', { name: words.payments.cancelConfirm }));
    expect(await window.findByText(words.payments.cancelFailed)).toBeTruthy();

    await user.click(window.getByRole('button', { name: words.payments.cancelConfirm }));
    await user.click(await window.findByRole('button', { name: words.payments.reload }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: words.payments.cancel }));
    window = within(await dialog());
    await user.type(window.getByRole('textbox', { name: words.payments.cancelReason }), ' sai ');
    await user.click(window.getByRole('button', { name: words.payments.cancelConfirm }));
    await waitFor(() => expect(cancelPayment).toHaveBeenCalledTimes(3));
    expect(cancelPayment.mock.calls[2]).toEqual([confirmed.id, ID, { reason: 'sai' }]);
    expect(cancelPayment.mock.calls[0]).toEqual([confirmed.id, ID, {}]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes each window on an answer with no order, as who may not see orders is answered', async () => {
    const unseen = { kind: 'done' as const, doc: null };
    const recordPayment = vi.fn<Api['recordPayment']>().mockResolvedValue(unseen);
    const cancelPayment = vi.fn<Api['cancelPayment']>().mockResolvedValue(unseen);
    drawn(orderOf({ payments: [payment()] }), { api: { recordPayment, cancelPayment } });

    await user.click(screen.getByRole('button', { name: words.payments.record }));
    await user.click(within(await dialog()).getByRole('button', { name: words.payments.record }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: words.payments.cancel }));
    await user.click(
      within(await dialog()).getByRole('button', { name: words.payments.cancelConfirm }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(recordPayment).toHaveBeenCalledOnce();
    expect(cancelPayment).toHaveBeenCalledOnce();
  });

  it('says to reload, in both windows, where the page is too old to save', async () => {
    const behind = () => Promise.reject(new ApiError(412, true, null, PAGE_BEHIND));
    drawn(orderOf({ payments: [payment()] }), {
      api: { recordPayment: behind, cancelPayment: behind },
    });
    for (const [open, press] of [
      [words.payments.record, words.payments.record],
      [words.payments.cancel, words.payments.cancelConfirm],
    ] as const) {
      await user.click(screen.getByRole('button', { name: open }));
      const window = within(await dialog());
      await user.click(window.getByRole('button', { name: press }));
      expect(await window.findByText(words.newVersion.failed)).toBeTruthy();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    }
  });

  it('closes the record window and the cancel window without pressing', async () => {
    drawn(orderOf({ payments: [payment()] }), { api: {} });
    await user.click(screen.getByRole('button', { name: words.payments.record }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: words.payments.cancel }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('the names on a payment', () => {
  const byLan = { id: '01CCCCCCCCCCCCCCCCCCCCCCCC', code: 'EMP-0002', name: 'Lan' };
  const from = { id: 'D20261220ABCDEFGHJKMNPQRSTV', number: 'GH-261220-001' };
  const doc = orderOf({
    payments: [
      payment({ by: byLan, cancelled: { at: 2, by: { ...byLan, name: 'Hà' } } }),
      payment({ id: '01JABCDEFGHJKMNPQRSTVWXYZ1', from }),
    ],
  });

  it('link to who took and cancelled it and to the delivery it closed from, for whoever may open them', () => {
    drawn(doc, {
      as: asUser('orders.canView', 'prices.canView', 'staff.canView', 'deliveries.canView'),
    });

    const link = (name: string) => screen.getByRole('link', { name }).getAttribute('href');
    expect(link('Lan')).toBe(`/staff/${byLan.id}`);
    expect(link('Hà')).toBe(`/staff/${byLan.id}`);
    expect(link(from.number)).toBe(`/deliveries/${from.id}`);
  });

  it('are words to whoever may open neither', () => {
    drawn(doc);

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(words.payments.byWho.replace('{{name}}', 'Lan'))).toBeTruthy();
    expect(
      screen.getByText(words.payments.fromClose.replace('{{number}}', from.number)),
    ).toBeTruthy();
  });
});
