import { MADE_DAYS } from '@credo/shared';
import { DEMO_DELIVERIES, DEMO_TODAY } from '@credo/shared/demo';
import { focusManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import { wholeLine } from '../../../tests/deliveries';
import { openApp, type Spied } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { type Api, ApiError } from '../../api';
import { CHECK_EVERY_MS } from '../../copies';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const user = userEvent.setup({ delay: null });
const LAN = 'EMP-0001';
const TUNG = 'EMP-0005';
const FAILED = words.common.copyFailed;

const mine = DEMO_DELIVERIES.find(
  (one) => one.day === DEMO_TODAY && one.driver.code === TUNG && one.state === 'waiting',
)!;
const any = DEMO_DELIVERIES.find((one) => one.day === DEMO_TODAY && one.state === 'waiting')!;

/** A read that answers as the fake does the first times and fails every time after. */
function failsAfterFirst(spied: Spied, original: Api, name: keyof Api, held = 1) {
  let reads = 0;
  (spied[name] as Mock<(...args: unknown[]) => Promise<unknown>>).mockImplementation((...args) =>
    ++reads <= held
      ? (original[name] as (...args: unknown[]) => Promise<unknown>)(...args)
      : Promise.reject(new ApiError(503)),
  );
}

const link = async (href: string) => {
  await waitFor(() => expect(document.querySelector(`a[href="${href}"]`)).not.toBeNull());
  await user.click(document.querySelector(`a[href="${href}"]`)!);
};

describe('a page whose re-read failed says so under its head', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it('the driver’s list and request: a first read draws no line, a check that fails draws it over what was held, on both', async () => {
    // a tablet: the list's panel there leads to the page
    atWidth('rows');
    openApp('/my-deliveries', {
      as: TUNG,
      override: (spied, original) => failsAfterFirst(spied, original, 'deliveriesCopy', MADE_DAYS),
    });
    // From 768 the card opens the request's quick view first; its foot leads on to the page.
    const open = async () => {
      await link(`/my-deliveries/${mine.id}`);
      const panel = await screen.findByRole('dialog');
      await user.click(
        within(panel).getByRole('button', {
          name: new RegExp(`^(${words.parts.openPage}|${words.myDeliveries.open})$`),
        }),
      );
    };
    expect(await screen.findByText(mine.customer.name)).toBeTruthy();
    expect(screen.queryByText(FAILED)).toBeNull();

    await open();
    expect(await screen.findByText(FAILED)).toBeTruthy();
    expect(screen.getByText(mine.customer.name)).toBeTruthy();

    // the page's own way back, apart from the menu's link of the same name
    await user.click(
      within(screen.getByRole('main')).getByRole('link', { name: words.myDeliveries.back }),
    );
    expect(await screen.findByText(FAILED)).toBeTruthy();
    expect(screen.getByText(mine.customer.name)).toBeTruthy();
  });

  it('the office’s request and order', async () => {
    openApp(`/deliveries/${any.id}`, {
      as: LAN,
      override: (spied, original) => {
        // The request's day is checked by its own page and by its order's.
        failsAfterFirst(spied, original, 'deliveriesCopy', 2);
        failsAfterFirst(spied, original, 'ordersCopy');
      },
    });
    expect(await screen.findByText(any.customer.name)).toBeTruthy();
    expect(screen.queryByText(FAILED)).toBeNull();

    await link(`/orders/${any.order.id}`);
    await screen.findByText(any.order.number, { exact: false });
    expect(screen.queryByText(FAILED)).toBeNull();

    await link(`/deliveries/${any.id}`);
    expect(await screen.findByText(FAILED)).toBeTruthy();
    expect(screen.getByText(any.customer.name)).toBeTruthy();

    await link(`/orders/${any.order.id}`);
    expect(await screen.findByText(FAILED)).toBeTruthy();
  });

  it('the orders’ list, where the app’s own ask fails: the orders stay drawn under the line', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    for (const width of ['phone', 'wide'] as const) {
      atWidth(width);
      const drawn = openApp('/orders', {
        as: LAN,
        override: (spied) => spied.checkCopies.mockRejectedValue(new ApiError(503)),
      });
      // a phone's row is a link too, named by its customer with the grey line under it, the code leading that
      const found = () => screen.findByRole('link', { name: new RegExp(any.order.number) });
      await found();
      expect(screen.queryByText(FAILED)).toBeNull();

      vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
      act(() => focusManager.setFocused(false));
      act(() => focusManager.setFocused(true));

      expect(await screen.findByText(FAILED)).toBeTruthy();
      await found();
      drawn.unmount();
    }
  });

  it('the driver’s day: the days held are checked together when it opens again, and a check that fails says so over them', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const day = `/deliveries/${DEMO_TODAY}/drivers/${any.driver.id}`;
    openApp(day, {
      as: LAN,
      override: (spied) => spied.checkCopies.mockRejectedValue(new ApiError(503)),
    });
    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.reconcile.open,
      }),
    ).toBeTruthy();
    // the driver is named under the head
    const whose = await screen.findByRole('link', { name: any.driver.name });
    expect(whose.parentElement!.textContent).toMatch(new RegExp(`^${any.driver.name}\\s· .`));
    await wholeLine();
    expect(screen.queryByText(FAILED)).toBeNull();

    await user.click(
      within(screen.getByRole('main')).getByRole('link', { name: words.reconcile.back }),
    );
    vi.setSystemTime(Date.now() + CHECK_EVERY_MS + 1000);
    await link(day);
    expect(await screen.findByText(FAILED)).toBeTruthy();
    // what was held is still drawn
    expect(screen.getByText(any.number, { exact: false })).toBeTruthy();
  });

  it('Settings > Staff: a save is kept for the next visit, and a re-read that fails says so over it', async () => {
    openApp('/settings/staff', {
      override: (spied, original) => failsAfterFirst(spied, original, 'getStaffSetup'),
    });
    const edit = words.setup.edit.replace('{{name}}', 'Kho');
    await user.click(await screen.findByRole('button', { name: edit }));
    expect(screen.queryByText(FAILED)).toBeNull();
    const field = screen.getAllByRole('textbox', { name: /^Name/ })[0];
    await user.type(field, '!');
    await user.click(screen.getByRole('button', { name: words.settings.save }));
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();

    await link('/settings');
    await link('/settings/staff');

    expect(await screen.findByText(FAILED)).toBeTruthy();
    expect(
      await screen.findByRole('button', { name: words.setup.edit.replace('{{name}}', 'Kho!') }),
    ).toBeTruthy();
  });
});
