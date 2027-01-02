import { addDays, HISTORY_DAYS, newFiledId, type Line } from '@credo/shared';
import { firstMade } from '../../tests/made';
import { newId } from '../ids';
import { driversIn } from '../../tests/staff';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { isWalkIn, type OrderAct } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { confirmThenSend } from '../../tests/give';
import { openApp, person, saves } from '../../tests/open';
import { menuAct } from '../../tests/orderMenu';
import { unhurried } from '../../tests/taps';
import { atWidth } from '../../tests/width';
import { ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const user = userEvent.setup({ delay: null });
const vi = DICTIONARIES.vi;
const moveTo = (word: string) => vi.history.order.movedTo.replace('{{word}}', word);
const ruled = (word: string, after: string) =>
  vi.history.order.ruled.replace('{{word}}', word).replace('{{after}}', after);
const given = (name: string) => vi.history.order.given.replace('{{name}}', name);
const sent = DEMO_ORDERS.find((one) => one.day === DEMO_TODAY && one.state === 'confirmed')!;
if (isWalkIn(sent.customer)) throw new Error('a walk-in buyer');
const sentCustomerId = sent.customer.id;
const at = `/orders/${sent.id}`;
/** The day on which the order is as old as the log keeps. */
const AGED = addDays(sent.day, HISTORY_DAYS);
const NOW = `${DEMO_TODAY}T09:00:00.000Z`;
const act = (over: Partial<OrderAct> & Pick<OrderAct, 'id' | 'action'>): OrderAct => ({
  at: NOW,
  by: 'Tuấn',
  ...over,
});
const STORY: OrderAct[] = [
  act({ id: 'a3', action: 'delivery.deliver', by: 'Bình', at: `${DEMO_TODAY}T11:00:00.000Z` }),
  act({ id: 'a2', action: 'order.confirm', to: 'Bình', at: `${DEMO_TODAY}T10:00:00.000Z` }),
  act({ id: 'a1', action: 'order.create' }),
];
const reading = (lines: OrderAct[]) => (spied: ReturnType<typeof openApp>['api']) =>
  spied.orderHistory.mockResolvedValue({ lines });
/** The history's press: on a phone the act of the "⋯" menu, opened first. */
const inMenu = async () => (await menuAct(user, vi.history.title))!;
/** The history's tab under the order's head from 768: its press, named by the title. */
const fold = () => screen.findByRole('tab', { name: vi.history.title });

// a press after one of the "⋯" sheet's is no second tap of it
beforeEach(unhurried);

describe('the history of an order, on a phone', () => {
  beforeEach(() => atWidth('phone'));

  it('reads nothing until its act of “⋯” is pressed, then says who gave it, who delivered it and who wrote it, newest first', async () => {
    const { api } = openApp(at, { language: 'vi', override: reading(STORY) });
    const press = await inMenu();
    expect(api.orderHistory).not.toHaveBeenCalled();

    await user.click(press);

    const titles = await screen.findAllByRole('heading', {
      name: new RegExp(
        `^(${vi.history.order.delivered}|${given('Bình')}|${vi.history.by.orderCreate})$`,
      ),
    });
    expect(titles.map((one) => one.textContent)).toEqual([
      vi.history.order.delivered,
      given('Bình'),
      vi.history.by.orderCreate,
    ]);
    expect(api.orderHistory).toHaveBeenCalledExactlyOnceWith(sent.id);
    const who = screen.getAllByText(vi.history.byWho).map((one) => one.parentElement?.textContent);
    expect(who).toEqual([
      expect.stringContaining('Bình'),
      expect.stringContaining('Tuấn'),
      expect.stringContaining('Tuấn'),
    ]);
  });

  it('customer-return: a customer’s return is a line of the order in the words of the act', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([act({ id: 'r1', action: 'order.return' }), ...STORY]),
    });
    await user.click(await inMenu());
    expect(await screen.findByRole('heading', { name: vi.history.by.orderReturn })).toBeTruthy();
  });

  it('own-statuses#15: words a move to another status and the rule that moved the order, in the company’s own words and, where it names none, the state’s', async () => {
    openApp(at, {
      language: 'vi',
      ownStatuses: true,
      override: reading([
        act({
          id: 'x5',
          action: 'delivery.deliver',
          ruled: { status: 'fulfilled', rule: 'delivered-fulfils', kind: 'order' },
        }),
        act({ id: 'x4', action: 'delivery.status', status: 'left' }),
        act({
          id: 'x3',
          action: 'delivery.status',
          ruled: { status: 'left', rule: 'on-its-way', kind: 'order' },
        }),
        act({ id: 'x2', action: 'order.status', status: 'confirmed' }),
        act({ id: 'x1', action: 'order.status', status: 'left' }),
      ]),
    });
    await user.click(await inMenu());

    const titles = await screen.findAllByRole('heading', { name: /Chuyển sang|tự động/ });
    expect(titles.map((one) => one.textContent)).toEqual([
      ruled('Hoàn tất', vi.history.order.after.delivered),
      moveTo('Đang giao'),
      ruled('Đang giao', vi.history.order.after.moved),
      moveTo('Chờ giao'),
      moveTo('Đang giao'),
    ]);
  });

  it('words-details#22: a company that sets nothing reads no rule’s line for a status that is only credo’s own state, the order delivered and the delivery cancelled alike, and a status it no longer holds as a step no longer used', async () => {
    openApp(at, {
      language: 'vi',
      confirmed: true,
      override: reading([
        act({
          id: 'y4',
          action: 'delivery.deliver',
          ruled: { status: 'fulfilled', rule: 'delivered-fulfils', kind: 'order' },
        }),
        act({ id: 'y4b', action: 'delivery.deliver' }),
        act({
          id: 'y3',
          action: 'delivery.cancel',
          ruled: { status: 'confirmed', rule: 'cancelled-frees', kind: 'order' },
        }),
        act({ id: 'y3b', action: 'delivery.cancel' }),
        act({
          id: 'y2',
          action: 'order.save',
          ruled: { status: 'gone-for-good', rule: 'old', kind: 'order' },
        }),
        act({ id: 'y1', action: 'order.status', status: 'gone-for-good' }),
      ]),
    });
    await user.click(await inMenu());

    const titles = await screen.findAllByRole('heading', {
      name: /Chuyển sang|tự động|Đã giao hàng|Hủy lượt/,
    });
    expect(titles.map((one) => one.textContent)).toEqual([
      vi.history.order.delivered,
      vi.history.by.deliveryCancel,
      ruled('Một bước không còn dùng', vi.history.order.after.other),
      moveTo(vi.history.order.gone),
    ]);
  });

  it('words-details#23: a delivery moved by the order’s rule is a line of its own, always drawn, in the delivery’s word, and a delivery cancelled as a day was closed says so', async () => {
    openApp(at, {
      language: 'vi',
      ownStatuses: true,
      override: reading([
        act({ id: 'z3', action: 'delivery.cancel', byClose: true }),
        act({
          id: 'z2',
          action: 'order.status',
          ruled: { status: 'left', rule: 'follows-the-order', kind: 'request' },
        }),
        act({
          id: 'z1',
          action: 'order.confirm',
          ruled: { status: 'waiting', rule: 'follows', kind: 'request' },
        }),
      ]),
    });
    await user.click(await inMenu());

    const titles = await screen.findAllByRole('heading', {
      name: /Giao hàng chuyển|Hủy phiếu giao/,
    });
    expect(titles.map((one) => one.textContent)).toEqual([
      vi.history.order.closed,
      vi.history.order.ruledRequest.replace('{{word}}', 'Đang giao'),
      vi.history.order.ruledRequest.replace('{{word}}', 'Chờ lấy hàng'),
    ]);
  });

  it('says a carrier and a code put right from what to what, a correction that sent the order back with no word of the company’s, and why each cancel was', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([
        act({
          id: 'm6',
          action: 'order.correct',
          ruled: { status: 'confirmed', rule: 'repack', kind: 'order' },
        }),
        act({
          id: 'm5',
          action: 'order.carrier',
          mended: { carrier: { from: 'Cũ', to: 'Mới' }, code: { to: 'A1' } },
        }),
        act({ id: 'm4', action: 'order.carrier', mended: { code: { from: 'A1' } } }),
        act({ id: 'm3', action: 'order.carrier', mended: { code: { from: 'A1', to: 'B2' } } }),
        act({ id: 'm2', action: 'delivery.cancel', failed: true, reason: 'khách vắng' }),
        act({ id: 'm1', action: 'order.cancel', rest: true }),
      ]),
    });
    await user.click(await inMenu());

    const code = vi.history.order;
    const titles = await screen.findAllByRole('heading', {
      name: new RegExp(`Cũ|A1|khách vắng|${code.cancelRest}|tự động`),
    });
    expect(titles.map((one) => one.textContent)).toEqual([
      ruled('Mới', code.after.corrected),
      `${code.carrierChanged.replace('{{from}}', 'Cũ').replace('{{to}}', 'Mới')}; ${code.codeAdded.replace('{{to}}', 'A1')}`,
      code.codeRemoved.replace('{{from}}', 'A1'),
      code.codeChanged.replace('{{from}}', 'A1').replace('{{to}}', 'B2'),
      `${code.failReported}: khách vắng`,
      code.cancelRest,
    ]);
  });

  it('reads the account owner’s own acts in words, never the log’s own', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([act({ id: 'r1', action: 'order.save', by: null })]),
    });
    await user.click(await inMenu());

    const owner = await screen.findByText(vi.history.owner);
    expect(owner.closest('div')?.textContent).toContain(vi.history.byWho);
  });

  it('words each act: changed, given and given again, and either cancel', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([
        act({ id: 'w6', action: 'delivery.driver', to: 'Dũng' }),
        act({ id: 'w5', action: 'delivery.cancel' }),
        act({ id: 'w4', action: 'order.cancel' }),
        act({ id: 'w3', action: 'order.send', to: 'Cường' }),
        act({ id: 'w2', action: 'order.send', to: 'Bình' }),
        act({ id: 'w1', action: 'order.save' }),
      ]),
    });
    await user.click(await inMenu());

    // the older line gave the order to nobody before it: a first give reads "given", the next "given again"
    await screen.findByText(vi.history.order.givenAgain.replace('{{name}}', 'Cường'));
    expect(screen.getByRole('heading', { name: given('Bình') })).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: vi.history.order.driver.replace('{{name}}', 'Dũng') }),
    ).toBeTruthy();
    for (const word of [
      vi.history.by.deliveryCancel,
      vi.history.by.orderCancel,
      vi.history.by.orderSave,
    ]) {
      expect(screen.getByRole('heading', { name: word })).toBeTruthy();
    }
  });

  it.each([
    ['a company that sets nothing', {}, 'Mới'],
    // a shop with steps of its own, as its entry writes them (the flow alone is read)
    [
      'a company with its own steps',
      { line: { steps: [], confirmed: { word: { vi: 'Chờ soạn hàng', en: 'To prepare' } } } },
      'Chờ soạn hàng',
    ],
    ['a company with no steps', { line: { steps: [] } }, vi.orders.state.confirmed],
  ] as const)(
    'reads %s’s confirm with nobody chosen as the step reached, and its first give as a give',
    async (_name, company, word) => {
      openApp(at, {
        language: 'vi',
        override: (spied, original, device) => {
          if ('line' in company) saves(company.line as unknown as Line)(spied, original, device);
          reading([
            act({ id: 'f2', action: 'order.send', to: 'Cường' }),
            act({ id: 'f1', action: 'order.confirm' }),
          ])(spied);
        },
      });
      await user.click(await inMenu());

      expect(await screen.findByRole('heading', { name: moveTo(word) })).toBeTruthy();
      expect(screen.getByRole('heading', { name: given('Cường') })).toBeTruthy();
    },
  );

  it('words the urgent mark and the taking of it off, each as the line the mark made', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([
        act({ id: 'u2', action: 'order.urgent', urgent: false }),
        act({ id: 'u1', action: 'order.urgent', urgent: true }),
      ]),
    });
    await user.click(await inMenu());

    expect(await screen.findByRole('heading', { name: vi.history.order.urgentOn })).toBeTruthy();
    expect(screen.getByRole('heading', { name: vi.history.order.urgentOff })).toBeTruthy();
  });

  it('words a payment by how it was taken or by the close that recorded it, and the cancel of one', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([
        act({ id: 'p4', action: 'order.paymentCancel', method: 'cash' }),
        act({ id: 'p3', action: 'order.payment', byClose: true, method: 'cash' }),
        act({ id: 'p2', action: 'order.payment', method: 'transfer' }),
        act({ id: 'p1', action: 'order.payment', method: 'cash' }),
      ]),
    });
    await user.click(await inMenu());

    for (const word of [
      vi.history.order.paymentCancelled,
      vi.history.order.paymentClosed,
      vi.history.order.paymentTransfer,
      vi.history.order.paymentCash,
    ]) {
      expect(await screen.findByRole('heading', { name: word })).toBeTruthy();
    }
  });

  it('words a hand-over outside by how the order left, and the finish of one sent with a carrier', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([
        act({ id: 'o3', action: 'order.outside-done' }),
        act({ id: 'o2', action: 'order.outside', outside: { how: 'carrier', carrier: 'GHN' } }),
        act({ id: 'o1', action: 'order.outside', outside: { how: 'counter' } }),
      ]),
    });
    await user.click(await inMenu());

    expect(
      await screen.findByRole('heading', { name: vi.history.order.outsideCounter }),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', {
        name: vi.history.order.outsideCarrier.replace('{{carrier}}', 'GHN'),
      }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: vi.history.order.outsideDone })).toBeTruthy();
  });

  it('words the office’s report of a delivery in the driver’s place', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([act({ id: 'd1', action: 'order.delivered' })]),
    });
    await user.click(await inMenu());

    expect(
      await screen.findByRole('heading', { name: vi.history.order.officeDelivered }),
    ).toBeTruthy();
  });

  it('office-act#3: the rule that finished the order after the office’s report reads “sau khi giao”', async () => {
    openApp(at, {
      language: 'vi',
      ownStatuses: true,
      override: reading([
        act({
          id: 'o1',
          action: 'order.delivered',
          ruled: { status: 'fulfilled', rule: 'delivered-fulfils', kind: 'order' },
        }),
      ]),
    });
    await user.click(await inMenu());

    expect(
      await screen.findByRole('heading', {
        name: ruled('Hoàn tất', vi.history.order.after.delivered),
      }),
    ).toBeTruthy();
  });

  it('a cancel’s line ends with the reason that was given, and one given none ends with the act alone', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([
        act({ id: 'r2', action: 'delivery.cancel', reason: 'Khách vắng' }),
        act({ id: 'r1', action: 'order.cancel' }),
      ]),
    });
    await user.click(await inMenu());

    expect(
      await screen.findByRole('heading', { name: `${vi.history.by.deliveryCancel}: Khách vắng` }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: vi.history.by.orderCancel })).toBeTruthy();
  });

  it('words a delivery’s move with the day it was moved to, in the language drawn, and the act alone where the line carries none', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([
        act({ id: 'm2', action: 'delivery.day', day: '2026-11-07' }),
        act({ id: 'm1', action: 'delivery.day' }),
      ]),
    });
    await user.click(await inMenu());

    expect(
      await screen.findByRole('heading', {
        name: vi.history.order.moved.replace('{{day}}', '07/11/2026'),
      }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: vi.history.by.deliveryDay })).toBeTruthy();
  });

  it('draws the lines it has words for of a newer answer, and leaves out an act of a later release', async () => {
    openApp(at, {
      language: 'vi',
      override: reading([
        act({ id: 'n2', action: 'order.teleport' as never }),
        act({ id: 'n1', action: 'order.save' }),
      ]),
    });
    await user.click(await inMenu());

    expect(await screen.findByRole('heading', { name: vi.history.by.orderSave })).toBeTruthy();
    expect(
      screen.getAllByRole('heading', { name: new RegExp(vi.history.by.orderSave) }),
    ).toHaveLength(1);
    expect(screen.queryByText(vi.history.failed)).toBeNull();
    expect(screen.getAllByText(vi.history.byWho)).toHaveLength(1);
  });

  it('says there is no history yet for an order younger than the log keeps, with no line', async () => {
    openApp(at, { language: 'vi', override: reading([]) });
    await user.click(await inMenu());

    expect((await screen.findByText(vi.orders.historyNone)).getAttribute('style')).toContain(
      'italic',
    );
    expect(screen.queryByText(vi.history.order.none)).toBeNull();
  });

  it('says that history is kept 180 days for an order made that long ago, with no line', async () => {
    openApp(at, { language: 'vi', today: AGED, override: reading([]) });
    await user.click(await inMenu());

    expect(await screen.findByText(vi.history.order.none)).toBeTruthy();
  });

  it('says it could not load, keeps the order readable, and reads again at a press', async () => {
    const { api } = openApp(at, {
      language: 'vi',
      override: (spied) => {
        spied.orderHistory.mockRejectedValueOnce(new ApiError(503));
        spied.orderHistory.mockResolvedValue({ lines: STORY });
      },
    });
    await user.click(await inMenu());

    expect(await screen.findByText(vi.history.failed)).toBeTruthy();
    // the order's head stands behind the failed history
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: vi.orders.orderTitle.replace('{{number}}', sent.number),
      }),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: vi.history.open }));

    expect(await screen.findByText(given('Bình'))).toBeTruthy();
    expect(screen.queryByText(vi.history.failed)).toBeNull();
    // and the order's own information is still there to read
    await user.click(screen.getByRole('button', { name: vi.parts.close }));
    expect(screen.getAllByText(sent.customer.name, { exact: false }).length).toBeGreaterThan(0);
    expect(api.orderHistory).toHaveBeenCalledTimes(2);
  });
});

describe('the history of an order, from 768', () => {
  it('is a tab, and reads only when its tab is opened', async () => {
    atWidth('wide');
    const { api } = openApp(at, { language: 'vi', override: reading(STORY) });
    const tab = await fold();
    expect(api.orderHistory).not.toHaveBeenCalled();

    await user.click(tab);

    expect(await screen.findByText(given('Bình'))).toBeTruthy();
    expect(api.orderHistory).toHaveBeenCalledExactlyOnceWith(sent.id);
  });

  it('is none on a draft open as a form', async () => {
    atWidth('wide');
    const draft = DEMO_ORDERS.find((one) => one.state === 'draft')!;
    openApp(`/orders/${draft.id}`, { language: 'vi' });

    await screen.findByRole('heading', {
      level: 2,
      name: vi.orders.orderTitle.replace('{{number}}', draft.number),
    });
    expect(screen.queryByRole('heading', { name: vi.history.title })).toBeNull();
  });
});

describe('the history of one delivery', () => {
  it('shows that delivery’s part alone, on the delivery’s page', async () => {
    atWidth('wide');
    const note = sent.request!;
    openApp(`/deliveries/${note.id}`, {
      language: 'vi',
      override: reading([
        act({ id: 'd2', action: 'delivery.deliver', delivery: note.id, by: 'Bình' }),
        act({ id: 'd1', action: 'delivery.cancel', delivery: 'another' }),
      ]),
    });
    await user.click(await fold());
    expect(await screen.findByRole('heading', { name: vi.history.order.delivered })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: vi.history.by.deliveryCancel })).toBeNull();
  });
});

describe('the fake keeps what it did to an order and its deliveries', () => {
  it('enters each act under who made it, and reads them as the back end does', async () => {
    atWidth('wide');
    const { api } = openApp('/orders', { language: 'vi' });
    const made = await firstMade(
      api.createOrder({
        id: newFiledId('orders', sent.day, newId()),
        customerId: sentCustomerId,
        lines: sent.lines.map((line) => ({ productId: line.productId, quantity: 1 })),
        extra: {},
      }),
    );
    const [driver] = await driversIn(api);
    const given = await confirmThenSend(api, made.record.id, {
      id: newFiledId('deliveries', made.record.day, newId()),
      version: made.v,
      driverId: driver.id,
      day: made.record.day,
    });
    if (given.kind !== 'done') throw new Error('not given');

    const read = await api.orderHistory(made.record.id);

    expect(read.lines.map((line) => [line.action, line.by, line.to])).toEqual([
      ['order.send', null, driver.name],
      ['order.confirm', null, undefined],
      ['order.create', null, undefined],
    ]);
  });

  it('refuses whoever may not see orders', async () => {
    atWidth('wide');
    const driver = person('EMP-0005');
    const first = driver.permissions;
    driver.permissions = { 'deliveries.canDeliver': true };
    try {
      const { api } = openApp('/', { language: 'vi', as: 'EMP-0005' });
      await screen.findAllByText(/./);

      await expect(api.orderHistory(sent.id)).rejects.toMatchObject({ status: 403 });
    } finally {
      driver.permissions = first;
    }
  });
});
