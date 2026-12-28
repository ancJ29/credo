import { ULID } from '@credo/shared';
import { DEMO_CODE } from '@credo/shared/demo';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pressCompanyCard } from '../../../tests/clientMenu';
import { wayBack } from '../../../tests/wayBack';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { newVersion } from '../../ids';
import { SAVED_SHOWN_MS } from '../../settingsGroups';

const words = DICTIONARIES.en;
const PATH = `/operator/clients/${DEMO_CODE}/settings-shown`;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });

const box = async (name: string) =>
  await screen.findByRole<HTMLInputElement>('checkbox', { name: new RegExp(`^${name}`) });
const branding = () => box(words.settings.group.branding.name);
const languages = () => box(words.settings.group.languages.name);
const staff = () => box(words.settings.group.staff.name);
const save = () => screen.getByRole('button', { name: words.settings.save });
const bar = () => screen.queryByTestId('save-bar');

const NOW = (over: object, version: string | null = null) => ({
  shown: {
    branding: true,
    languages: true,
    staff: true,
    customers: true,
    orders: true,
    deliveries: true,
    reconcile: true,
    products: true,
    prices: true,
    stock: true,
    flow: true,
    ...over,
  },
  version,
});

describe('what credo’s operator chooses a company’s Settings shows', () => {
  afterEach(() => vi.useRealTimers());

  it('has one way back above the title, to the company’s page, and the intro with the line on how it saves', async () => {
    open();
    await branding();

    const links = screen
      .getAllByRole('link', { name: 'Minh Phát' })
      .filter((one) => !one.hasAttribute('aria-current'));
    expect(links.map((one) => one.getAttribute('href'))).toEqual([
      `/operator/clients/${DEMO_CODE}`,
    ]);
    expect(bar()).toBeNull();
  });

  it('opens from the company’s page, titled by its row’s name', async () => {
    openApp('/operator/clients', { operator: true });
    await pressCompanyCard(DEMO_CODE, words.operator.shown);

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.shown,
      }),
    ).toBeTruthy();
  });

  it('draws the three groups, each its name, all ticked for a company nobody has set', async () => {
    open();

    for (const name of [
      words.settings.group.branding.name,
      words.settings.group.languages.name,
      words.settings.group.staff.name,
    ]) {
      const one = await box(name);
      expect(one.checked).toBe(true);
    }
  });

  it('draws the eleven sections of Settings in the company page’s four groups and order, each its own name', async () => {
    open();
    await branding();

    expect(screen.getAllByRole('heading', { level: 3 }).map((one) => one.textContent)).toEqual([
      words.settings.groupsCompany,
      words.settings.groupsPeople,
      words.settings.groupsOrders,
      words.settings.groupsProducts,
    ]);
    const names = [
      'branding',
      'languages',
      'staff',
      'customers',
      'orders',
      'deliveries',
      'reconcile',
      'flow',
      'products',
      'prices',
      'stock',
    ].map((id) => words.settings.group[id as keyof typeof words.settings.group].name);
    const drawn = screen.getAllByRole('checkbox');
    expect(drawn).toHaveLength(11);
    for (const [at, name] of names.entries()) expect(await box(name)).toBe(drawn[at]);
  });

  it('ticks as the company is shown, any group off, even all three', async () => {
    open({
      override: (api) =>
        api.getSettingsShown.mockResolvedValue(
          NOW(
            {
              branding: false,
              languages: false,
              staff: false,
              customers: false,
              orders: false,
              deliveries: false,
              reconcile: false,
              products: false,
              prices: false,
              stock: false,
              flow: false,
            },
            newVersion(),
          ),
        ),
    });

    expect((await branding()).checked).toBe(false);
    expect((await languages()).checked).toBe(false);
    expect((await staff()).checked).toBe(false);
  });

  it('A save sends the three ticks with the version read, says saved, and opened again the page shows them', async () => {
    const first = open();
    await userEvent.click(await staff());
    await userEvent.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(first.api.setSettingsShown).toHaveBeenCalledWith(DEMO_CODE, {
      shown: {
        branding: true,
        languages: true,
        staff: false,
        customers: true,
        orders: true,
        deliveries: true,
        reconcile: true,
        products: true,
        prices: true,
        stock: true,
        flow: true,
      },
      version: null,
    });
    expect((await staff()).checked).toBe(false);

    await userEvent.click(await staff());
    await userEvent.click(save());
    await waitFor(() => expect(first.api.setSettingsShown).toHaveBeenCalledTimes(2));
    expect(first.api.setSettingsShown.mock.calls[1]?.[1].version).toMatch(ULID);
    first.unmount();

    open();
    expect((await staff()).checked).toBe(true);
  });

  it('shows the root’s save bar while a tick differs from what is saved, naming it, and Undo takes it away', async () => {
    open();
    await userEvent.click(await staff());

    expect(
      within(bar()!).getByText(
        words.settings.dirty
          .replace('{{count}}', '1')
          .replace('{{group}}', words.operator.shown)
          .replace('{{fields}}', words.settings.group.staff.name),
      ),
    ).toBeTruthy();

    await userEvent.click(within(bar()!).getByRole('button', { name: words.settings.undo }));
    expect(bar()).toBeNull();
    expect((await staff()).checked).toBe(true);
    // a tick put back as it was needs no save either
    await userEvent.click(await staff());
    await userEvent.click(await staff());
    expect(bar()).toBeNull();
  });

  it('keeps the “Saved” mark by the title for four seconds, then takes it away', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open();
    await userEvent.click(await staff());
    await userEvent.click(save());

    const mark = await screen.findByRole('status');
    expect(mark.textContent).toBe(words.settings.savedMark);
    act(() => void vi.advanceTimersByTime(SAVED_SHOWN_MS + 100));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('A save over a newer one keeps what was ticked and says so; their version is shown on a press', async () => {
    open({
      override: (api) =>
        api.setSettingsShown.mockResolvedValue({
          kind: 'conflict',
          current: NOW({ branding: false }, newVersion()),
        }),
    });
    await userEvent.click(await staff());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.shownConflict)).toBeTruthy();
    expect((await branding()).checked).toBe(true);
    expect((await staff()).checked).toBe(false);
    expect(bar()).not.toBeNull();

    await userEvent.click(screen.getByRole('button', { name: words.operator.ticksReload }));
    expect((await branding()).checked).toBe(false);
    expect((await staff()).checked).toBe(true);
    expect(bar()).toBeNull();
    expect(screen.queryByText(words.operator.shownConflict)).toBeNull();
  });

  it('A failed save keeps the ticks, and says it did not save; Undo takes the message away', async () => {
    open({ cue: 'setSettingsShown:503' });
    await userEvent.click(await staff());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.shownFailed)).toBeTruthy();
    expect((await staff()).checked).toBe(false);

    await userEvent.click(within(bar()!).getByRole('button', { name: words.settings.undo }));
    expect(screen.queryByText(words.operator.shownFailed)).toBeNull();
  });

  it('A 401 on the save opens the prompt over the page, the ticks kept', async () => {
    open({ override: (api) => api.setSettingsShown.mockRejectedValue(new ApiError(401)) });
    await userEvent.click(await staff());
    await userEvent.click(save());

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    expect((await staff()).checked).toBe(false);
  });

  it('An unknown code is not found, with the way back', async () => {
    openApp('/operator/clients/nobody/settings-shown', { operator: true });

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });
});
