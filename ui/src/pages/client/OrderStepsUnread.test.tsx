// The company's steps not read on this device: nothing of credo's default line stands in for them, and no press of a
// step is offered, but the driver's report.
import { DEFAULT_LINE } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_ORDERS, DEMO_TODAY } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi as vitest } from 'vitest';
import { openApp, type Spied } from '../../../tests/open';
import { unhurried } from '../../../tests/taps';
import { atWidth } from '../../../tests/width';
import type { Api } from '../../api';
import { DICTIONARIES } from '../../i18n';

const vi = DICTIONARIES.vi;
const user = userEvent.setup({ delay: null });
const today = DEMO_ORDERS.filter((one) => one.day === DEMO_TODAY && one.lines.length > 0);
const draft = today.find((one) => one.state === 'draft')!;
const confirmed = today.find((one) => one.state === 'confirmed' && one.request === null)!;
const DRIVER = 'EMP-0005';
const waiting = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.state === 'waiting' && one.driver.code === DRIVER,
)!;

const PLACE = DEFAULT_LINE.confirmed!.act!.vi;
const START = DEFAULT_LINE.left!.note.act!.vi;
const STEPS = [
  PLACE,
  ...DEFAULT_LINE.steps.map(({ act }) => act!.vi),
  vi.orders.confirmAlone,
  vi.orders.confirm,
  vi.orders.outside,
  vi.orders.cancelOrder,
  DEFAULT_LINE.cancelled!.order!.act!.vi,
];

/** The copy that holds the steps cannot be read. */
const unread = (spied: Spied) =>
  void spied.listFieldsCopy.mockImplementation(() => Promise.reject(new Error('down')));

/** The copy read, of a company that saved no line. */
const noneSaved = (spied: Spied, original: Api) =>
  void spied.listFieldsCopy.mockImplementation(async (version) => {
    const reply = await original.listFieldsCopy(version);
    if (!reply.changed) return reply;
    const { line: _own, ...data } = reply.data;
    return { ...reply, data };
  });

const open = (path: string, override: (spied: Spied, original: Api) => void, as?: string) =>
  openApp(path, { language: 'vi', override, ...(as ? { as } : {}) });

const offered = (names: readonly string[]) =>
  names.filter((name) => screen.queryAllByRole('button', { name }).length > 0);

beforeEach(unhurried);

describe('an order’s page while the company’s steps are not read', () => {
  it.each(['phone', 'wide'] as const)(
    'says the stage’s own word and offers no press of a step (%s)',
    async (width) => {
      atWidth(width);
      const { api } = open(`/orders/${confirmed.id}`, unread);
      await screen.findAllByText(vi.orders.state.confirmed);
      await waitFor(() => expect(api.listFieldsCopy).toHaveBeenCalled());

      expect(screen.queryByText(DEFAULT_LINE.confirmed!.word.vi)).toBeNull();
      expect(offered(STEPS)).toEqual([]);
    },
  );

  it('offers a draft no confirm', async () => {
    atWidth('wide');
    const { api } = open(`/orders/${draft.id}`, unread);
    await screen.findAllByText(vi.orders.state.draft);
    await waitFor(() => expect(api.listFieldsCopy).toHaveBeenCalled());

    expect(offered(STEPS)).toEqual([]);
  });

  it('runs credo’s default steps once the copy says the company saved none', async () => {
    atWidth('wide');
    open(`/orders/${draft.id}`, noneSaved);
    await user.click(await screen.findByRole('button', { name: PLACE }));

    expect(await screen.findByRole('button', { name: DEFAULT_LINE.steps[0].act!.vi })).toBeTruthy();
  });
});

describe('a delivery while the company’s steps are not read', () => {
  it('is not cancelled by the office, and is once they are read', async () => {
    atWidth('wide');
    const { api } = open(`/deliveries/${waiting.id}`, unread);
    await screen.findAllByText(vi.orders.state.waiting);
    await waitFor(() => expect(api.listFieldsCopy).toHaveBeenCalled());
    expect(offered([vi.orders.cancelRequest])).toEqual([]);
  });

  it('offers the office its cancel where the copy is read', async () => {
    atWidth('wide');
    open(`/deliveries/${waiting.id}`, noneSaved);

    expect(await screen.findByRole('button', { name: vi.orders.cancelRequest })).toBeTruthy();
  });

  it('is still reported by its driver, who takes no step before it', async () => {
    atWidth('phone');
    const { api } = open(`/my-deliveries/${waiting.id}`, unread, DRIVER);
    await screen.findByRole('button', { name: vi.myDeliveries.deliver });
    await waitFor(() => expect(api.listFieldsCopy).toHaveBeenCalled());
    expect(offered([START])).toEqual([]);

    await user.upload(
      screen.getByLabelText(vi.myDeliveries.photoField),
      new File(['x'], 'shot.jpg', { type: 'image/jpeg' }),
    );

    expect(await screen.findByRole('button', { name: vi.myDeliveries.send })).toBeTruthy();
  });
});

/** Fails until `back`. */
const failsFirst = () => {
  const copy = { failing: true };
  const override = (spied: Spied, original: Api) =>
    void spied.listFieldsCopy.mockImplementation((version) =>
      copy.failing ? Promise.reject(new Error('down')) : original.listFieldsCopy(version),
    );
  return { copy, override };
};

const said = () => screen.queryAllByText(vi.common.partFailed);
const retry = () => screen.getByRole('button', { name: vi.common.retry });

describe('what a page says of steps that could not be read', () => {
  it.each(['phone', 'wide'] as const)(
    'says so once on the order’s page, and its retry brings the presses (%s)',
    async (width) => {
      atWidth(width);
      const { copy, override } = failsFirst();
      open(`/orders/${draft.id}`, override);
      await screen.findByText(vi.common.partFailed);
      expect(said()).toHaveLength(1);
      expect(offered(STEPS)).toEqual([]);

      copy.failing = false;
      await user.click(retry());

      expect(await screen.findByRole('button', { name: PLACE })).toBeTruthy();
      expect(said()).toEqual([]);
    },
  );

  it('says so once on the note’s page, and its retry brings the cancel', async () => {
    atWidth('wide');
    const { copy, override } = failsFirst();
    open(`/deliveries/${waiting.id}`, override);
    await screen.findByText(vi.common.partFailed);
    expect(said()).toHaveLength(1);

    copy.failing = false;
    await user.click(retry());

    expect(await screen.findByRole('button', { name: vi.orders.cancelRequest })).toBeTruthy();
    expect(said()).toEqual([]);
  });

  it('says nothing while the steps are first being read', async () => {
    atWidth('wide');
    const { api } = open(
      `/orders/${draft.id}`,
      (spied) => void spied.listFieldsCopy.mockImplementation(() => new Promise(() => {})),
    );
    await screen.findAllByText(vi.orders.state.draft);
    await waitFor(() => expect(api.listFieldsCopy).toHaveBeenCalled());

    expect(said()).toEqual([]);
  });

  it('reads the order too by the one retry where neither could be read', async () => {
    atWidth('wide');
    const { copy, override } = failsFirst();
    open(`/orders/${draft.id}`, (spied, original) => {
      override(spied, original);
      spied.ordersCopy.mockImplementation((day, version) =>
        copy.failing ? Promise.reject(new Error('down')) : original.ordersCopy(day, version),
      );
    });
    await screen.findByText(vi.common.loadFailed);
    expect(screen.getAllByText(vi.common.loadFailed)).toHaveLength(1);

    copy.failing = false;
    await user.click(retry());

    expect(await screen.findByRole('button', { name: PLACE })).toBeTruthy();
    expect(screen.queryByText(vi.common.loadFailed)).toBeNull();
  });

  it('reads the order alone by its retry where the steps were read', async () => {
    atWidth('wide');
    const order = { failing: true };
    const { api } = open(`/orders/${draft.id}`, (spied, original) => {
      spied.ordersCopy.mockImplementation((day, version) =>
        order.failing ? Promise.reject(new Error('down')) : original.ordersCopy(day, version),
      );
    });
    await screen.findByText(vi.common.loadFailed);
    const steps = api.listFieldsCopy.mock.calls.length;

    order.failing = false;
    await user.click(retry());

    expect(await screen.findByRole('button', { name: PLACE })).toBeTruthy();
    expect(api.listFieldsCopy.mock.calls).toHaveLength(steps);
  });

  describe('where the order’s own check failed too', () => {
    beforeEach(() => void vitest.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => void vitest.useRealTimers());

    it('says one line, whose retry reads both', async () => {
      atWidth('wide');
      const { api } = open(`/orders/${draft.id}`, unread);
      await screen.findByText(vi.common.partFailed);
      api.checkCopies.mockImplementation(() => Promise.reject(new Error('down')));
      await vitest.advanceTimersByTimeAsync(61_000);

      expect(said()).toHaveLength(1);
      expect(screen.queryByTestId('copy-failed')).toBeNull();
      const [steps, orders] = [
        api.listFieldsCopy.mock.calls.length,
        api.ordersCopy.mock.calls.length,
      ];
      await userEvent.setup({ advanceTimers: vitest.advanceTimersByTime }).click(retry());

      await waitFor(() => expect(api.listFieldsCopy.mock.calls.length).toBeGreaterThan(steps));
      expect(api.ordersCopy.mock.calls.length).toBeGreaterThan(orders);
    });
  });

  describe('where the device holds them', () => {
    beforeEach(() => void vitest.useFakeTimers({ shouldAdvanceTime: true }));
    afterEach(() => void vitest.useRealTimers());

    it('says nothing of a check of them that failed', async () => {
      atWidth('wide');
      const { api } = openApp(`/orders/${draft.id}`, { language: 'vi' });
      await screen.findByRole('button', { name: PLACE });
      api.checkCopies.mockImplementation(() => Promise.reject(new Error('down')));

      // the app's own ask of every copy held, a minute on
      await vitest.advanceTimersByTimeAsync(61_000);

      // the order's own line says the check failed: the ask was made of the steps too
      await screen.findByTestId('copy-failed');
      expect(Object.keys(api.checkCopies.mock.calls.at(-1)![0])).toContain('list-fields');
      expect(said()).toEqual([]);
      expect(screen.getByRole('button', { name: PLACE })).toBeTruthy();
    });
  });
});
