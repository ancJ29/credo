import type { Line } from '@credo/shared';
import { DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi as vitest } from 'vitest';
import { byRoot, openApp } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const vi = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const draft = DEMO_ORDERS.find(
  (one) => one.day === DEMO_TODAY && one.state === 'draft' && one.lines.length > 0,
)!;
const step = (word: string, act: string) => ({
  word: { vi: word, en: word },
  act: { vi: act, en: act },
});
/** A made-up company's line, unlike any kind's entry (`order-own-steps.route.test.ts` drives the same on the server). */
const BAKERY: Line = {
  steps: [
    { key: 'step-0a1b2c3d', ...step('Đang nướng', 'Vào lò') },
    { key: 'weigh', ...step('Chờ cân', 'Ra lò') },
    { key: 'lacking', aside: true, ...step('Thiếu bánh', 'Báo thiếu bánh') },
    { key: 'boxed', ...step('Đã đóng hộp', 'Đóng hộp') },
    { key: 'hold-back', aside: true, ...step('Chờ mẻ sau', 'Chờ mẻ sau') },
    { key: 'dock', ...step('Ở quầy giao', 'Ra quầy') },
  ],
  giveFrom: 'dock',
  rest: 'hold-back',
  count: 'weigh',
};

async function atWeigh(line: Line) {
  atWidth('wide');
  const drawn = openApp(`/orders/${draft.id}`, {
    language: 'vi',
    override: (_spied, original, device) =>
      void byRoot(device, () => original.saveFlowSetup({ line, version: null })),
  });
  await user.click(await screen.findByRole('button', { name: vi.orders.confirmAlone }));
  // at the confirm: the first step's own button, and no count yet
  await screen.findByRole('button', { name: 'Vào lò' });
  expect(screen.queryByRole('button', { name: vi.orders.count })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Vào lò' }));
  await user.click(await screen.findByRole('button', { name: 'Ra lò' }));
  return drawn;
}

beforeEach(unhurried);

describe('the order page of a company with its own keys and the count at its second step', () => {
  it('with the tick: "Kiểm hàng" stands at its counting step in place of the two hand moves, and lands by place', async () => {
    const { api } = await atWeigh(BAKERY);
    const count = await screen.findByRole('button', { name: vi.orders.count });
    expect(count).toBeTruthy();
    // the hand's ways on and aside are not drawn; the way back is
    expect(screen.queryByRole('button', { name: 'Đóng hộp' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Báo thiếu bánh' })).toBeNull();
    await user.click(count);
    const dialog = within(await screen.findByRole('dialog'));
    for (const tick of dialog.getAllByRole('checkbox')) await user.click(tick);
    const done = dialog
      .getAllByRole('button')
      .find((one) => one.textContent?.startsWith(vi.orders.countDone.split('{{')[0]));
    await user.click(done!);
    await waitFor(() => expect(api.countOrder).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // landed on the path's next step, by its place: its name shows, and the next button is the step after
    expect((await screen.findAllByText('Đã đóng hộp')).length).toBeGreaterThan(0);
    expect(await screen.findByRole('button', { name: 'Ra quầy' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: vi.orders.count })).toBeNull();
  });

  it('without the tick: no "Kiểm hàng", the hand moves on and aside as before', async () => {
    const { count: _off, ...plain } = BAKERY;
    const { api } = await atWeigh(plain);
    expect(await screen.findByRole('button', { name: 'Đóng hộp' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Báo thiếu bánh' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: vi.orders.count })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Đóng hộp' }));
    expect(await screen.findByRole('button', { name: 'Ra quầy' })).toBeTruthy();
    expect(api.countOrder).not.toHaveBeenCalled();
  });
});

describe('a step whose key is one of the row’s own presses', () => {
  it('stands beside that press: both are drawn, and React meets no key twice', async () => {
    atWidth('wide');
    const errors = vitest.spyOn(console, 'error');
    const line: Line = {
      steps: [
        { key: 'send', aside: true, ...step('Đã gói', 'Gói hàng') },
        { key: 'b', ...step('Xong', 'Làm xong') },
      ],
    };
    openApp(`/orders/${draft.id}`, {
      language: 'vi',
      override: (_spied, original, device) =>
        void byRoot(device, () => original.saveFlowSetup({ line, version: null })),
    });
    await user.click(await screen.findByRole('button', { name: vi.orders.confirmAlone }));

    expect(await screen.findByRole('button', { name: 'Gói hàng' })).toBeTruthy();
    expect(screen.getByRole('button', { name: vi.orders.confirm })).toBeTruthy();
    expect(errors.mock.calls.filter((said) => said.join(' ').includes('same key'))).toEqual([]);
    errors.mockRestore();
  });
});
