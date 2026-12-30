import { type TrackedReply } from '@credo/shared';
import { DEMO_CONFIG, DEMO_CUSTOMERS } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp, type Spied } from '../../tests/open';
import { atWidth, hideByWidthNow } from '../../tests/width';
import { type Api, ApiError } from '../api';
import { DICTIONARIES } from '../i18n';

const words = DICTIONARIES.vi.track;
const user = userEvent.setup({ delay: null });
const PHONE = '0907500001';
const customer = DEMO_CUSTOMERS[0];
/** A link of the demo's customer, as the fake makes one. */
const handle = `${customer.id}.${'fake-link-0-'.padEnd(43, 'a')}`;
const address = `/track?client-code=demo#${handle}`;

/** The demo company gives its customers links. */
const tracking = (_spied: Spied, original: Api) =>
  void original.saveConfig({ ...DEMO_CONFIG, customerTracking: { on: true, phone: PHONE } }, 'v1');

/** The orders the link answers with, the company still giving links. */
const answering = (reply: TrackedReply) => (spied: Spied, original: Api) => {
  tracking(spied, original);
  spied.getTracked.mockResolvedValue(reply);
};

const LINE = { name: 'Quần short thể thao nữ', unit: 'cái', quantity: 50 };
const ORDER = { number: 'DH-261230-001', day: '2026-12-30', lines: [LINE] };

beforeEach(() => {
  hideByWidthNow();
  atWidth('phone');
});

const call = () => screen.getByRole('link', { name: words.callShop });

describe('a customer’s own orders, by their link', () => {
  it('draws the customer’s unfinished orders to whoever opens the link, a phone signed in as staff staying signed in', async () => {
    const { device, api } = openApp(address, { language: 'vi', override: tracking });
    const signedIn = device.authId();

    expect(
      await screen.findByRole('heading', { name: `Đơn hàng của ${customer.name}` }),
    ).toBeTruthy();
    expect(call().getAttribute('href')).toBe(`tel:${PHONE}`);
    expect(signedIn).not.toBeNull();
    expect(device.authId()).toBe(signedIn);
    expect(api.getTracked).toHaveBeenCalledWith('demo', handle);
    expect(api.me).not.toHaveBeenCalled();
    expect(api.getConfig).not.toHaveBeenCalled();
  });

  it('draws the first order open and the others folded, five lines and then the rest', async () => {
    const many = Array.from({ length: 11 }, (_, at) => ({
      ...LINE,
      name: `Sản phẩm ${at + 1}`,
    }));
    openApp(address, {
      override: answering({
        customer: 'Shop Hoàng Long',
        orders: [
          { ...ORDER, stage: 'waiting', on: '2026-12-31', lines: many },
          {
            ...ORDER,
            number: 'DH-261228-004',
            stage: 'part',
            carrier: 'Viettel Post',
            code: 'VT123',
            lines: [
              {
                ...LINE,
                delivered: 20,
                picks: {
                  fields: [{ key: 'size', label: { vi: 'Cỡ', en: 'Size' } }],
                  cells: [{ of: { size: 'M' }, quantity: 50 }],
                },
              },
            ],
          },
          {
            ...ORDER,
            number: 'DH-261227-001',
            stage: 'delivered',
            on: '2026-12-29',
            lines: [],
            message: 'cho chị 20 cái',
          },
          { ...ORDER, number: 'DH-261226-001', stage: 'carrier', carrier: 'Nhà xe Kim Long' },
          { ...ORDER, number: 'DH-261225-001', stage: 'onTheWay' },
          { ...ORDER, number: 'DH-261224-001', stage: 'received' },
        ],
      }),
    });

    expect(await screen.findByText('Sản phẩm 5')).toBeTruthy();
    expect(screen.queryByText('Sản phẩm 6')).toBeNull();
    expect(screen.getByRole('heading', { name: /Đang chờ giao.*Thứ\s+Năm\s+31\/12/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Xem thêm 6 sản phẩm' }));
    expect(screen.getByText('Sản phẩm 11')).toBeTruthy();

    for (const stage of [
      words.part,
      'Đã giao 29/12',
      'Đã gửi qua Nhà xe Kim Long',
      words.onTheWay,
      words.received,
    ]) {
      expect(screen.getByRole('button', { name: stage })).toBeTruthy();
    }
    await user.click(screen.getByRole('button', { name: words.part }));
    expect(screen.getByText('đã giao 20/50')).toBeTruthy();
    expect(screen.getByText('Cỡ: M 50')).toBeTruthy();
    expect(screen.getByText('Đã gửi qua Viettel Post')).toBeTruthy();
    expect(screen.getByText('Mã vận đơn: VT123')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Đã giao 29/12' }));
    expect(screen.getByText('cho chị 20 cái')).toBeTruthy();
  });

  it('names a day to come as one, and where the rest of an order sent in parts is', async () => {
    const day = '2026-12-31';
    const orders = [
      { stage: 'received', on: day },
      { stage: 'waiting', on: day },
      { stage: 'waitingPart', on: day },
      { stage: 'onTheWayPart' },
      { stage: 'part', rest: 'waiting', on: day },
      { stage: 'part', rest: 'waiting' },
      { stage: 'part', rest: 'onTheWay' },
      { stage: 'part', rest: 'someWaiting', on: day },
      { stage: 'part', rest: 'someWaiting' },
      { stage: 'part', rest: 'someOnTheWay' },
    ] as const;
    openApp(address, {
      language: 'vi',
      override: answering({
        customer: 'A',
        orders: orders.map((order, at) => ({
          ...ORDER,
          ...order,
          number: `DH-261230-0${10 + at}`,
        })),
      }),
    });
    await screen.findByRole('heading', { name: /Đơn hàng của/ });
    // the first is the open one's heading, the others the folds' presses; a comma parts what the eye reads by a dot
    const [first, ...others] = [
      'Đã nhận đơn, Dự kiến giao Thứ Năm 31/12',
      'Đang chờ giao, Dự kiến giao Thứ Năm 31/12',
      'Đang chờ giao một phần, Dự kiến giao Thứ Năm 31/12',
      'Đang giao một phần',
      'Đã giao một phần, Phần còn lại dự kiến giao Thứ Năm 31/12',
      'Đã giao một phần, Phần còn lại đang chờ giao',
      'Đã giao một phần, Phần còn lại đang giao',
      'Đã giao một phần, Một phần còn lại dự kiến giao Thứ Năm 31/12',
      'Đã giao một phần, Một phần còn lại đang chờ giao',
      'Đã giao một phần, Một phần còn lại đang giao',
    ];
    // the day is glued to its weekday by no-break spaces
    const read = (expected: string) => (name: string) =>
      name.replaceAll('\u00a0', ' ') === expected;
    expect(screen.getByRole('heading', { name: read(first) })).toBeTruthy();
    for (const other of others)
      expect(screen.getByRole('button', { name: read(other) })).toBeTruthy();
  });

  it('marks what it drew where it could not be read again, and reads again at a press', async () => {
    const { api } = openApp(address, { language: 'vi', override: tracking });
    expect(await screen.findByRole('heading', { name: /Đơn hàng của/ })).toBeTruthy();
    expect(screen.queryByText(words.loadFailed)).toBeNull();
    api.getTracked.mockRejectedValueOnce(new ApiError(null));
    window.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText(words.loadFailed)).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Đơn hàng của/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: DICTIONARIES.vi.common.retry }));
    await vi.waitFor(() => expect(screen.queryByText(words.loadFailed)).toBeNull());
  });

  it('says there is none', async () => {
    openApp(address, { override: answering({ customer: 'A', orders: [] }) });
    expect(await screen.findByText(words.none)).toBeTruthy();
  });

  it('says the link no longer works to a secret the server refuses, with the call', async () => {
    openApp(`/track?client-code=demo#${customer.id}.${'b'.repeat(43)}`, { override: tracking });
    expect(await screen.findByText(words.refused)).toBeTruthy();
    expect(screen.getByText(words.askAgain)).toBeTruthy();
    expect(call()).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Đơn hàng của/ })).toBeNull();
  });

  it('asks nothing of a link cut short', async () => {
    const { api } = openApp(`/track?client-code=demo#${customer.id}`, { override: tracking });
    expect(await screen.findByText(words.refused)).toBeTruthy();
    expect(api.getTracked).not.toHaveBeenCalled();
  });

  it('says the same of an address that names no company, and of one nobody has', async () => {
    openApp('/track', { language: 'vi' });
    expect(await screen.findByText(words.refused)).toBeTruthy();
    expect(screen.getByText(words.askAgain)).toBeTruthy();
  });

  it('says the same of a company the server does not know', async () => {
    openApp(address, {
      override: (spied) => spied.getTrackedShop.mockRejectedValue(new ApiError(404)),
    });
    expect(await screen.findByText(words.refused)).toBeTruthy();
  });

  it('offers to try again where the company, then the orders, could not be read', async () => {
    openApp(address, {
      override: (spied, original) => {
        tracking(spied, original);
        spied.getTrackedShop.mockRejectedValueOnce(new ApiError(503));
        spied.getTracked.mockRejectedValueOnce(new ApiError(null));
      },
    });
    const retry = () => screen.findByRole('button', { name: DICTIONARIES.vi.common.retry });
    await user.click(await retry());
    expect(await screen.findByText(words.loadFailed)).toBeTruthy();
    await user.click(await retry());
    expect(await screen.findByRole('heading', { name: /Đơn hàng của/ })).toBeTruthy();
  });

  it('offers to try again where the settings’ read is answered as to nobody signed in', async () => {
    openApp(address, {
      language: 'vi',
      override: (spied) => spied.getTrackedShop.mockRejectedValue(new ApiError(401)),
    });
    expect(await screen.findByText(words.loadFailed)).toBeTruthy();
  });

  it('takes what it read away when a later read is refused: the link was turned off', async () => {
    const { api } = openApp(address, { override: tracking });
    expect(await screen.findByRole('heading', { name: /Đơn hàng của/ })).toBeTruthy();
    api.getTracked.mockRejectedValue(new ApiError(401));
    window.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText(words.refused)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Đơn hàng của/ })).toBeNull();
  });
});
