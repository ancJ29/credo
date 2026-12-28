import { ULID } from '@credo/shared';
import { DEMO_CODE, DEMO_MADE_TAG } from '@credo/shared/demo';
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
const PATH = `/operator/clients/${DEMO_CODE}/sign-in-methods`;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });

const box = async (name: string) =>
  await screen.findByRole<HTMLInputElement>('checkbox', { name: new RegExp(`^${name}`) });
const code = () => box(words.operator.methodCode);
const email = () => box(words.operator.methodEmail);
const qr = () => box(words.operator.methodQr);
const passkey = () => box(words.operator.methodPasskey);
const save = () => screen.getByRole('button', { name: words.settings.save });
const bar = () => screen.queryByTestId('save-bar');

const NOW = (over: object, version: string = DEMO_MADE_TAG) => ({
  methods: { code: false, email: false, qr: false, passkey: false, ...over },
  version,
});

describe('what credo’s operator sets as a company’s sign-in methods', () => {
  afterEach(() => vi.useRealTimers());

  it('has one way back above the title, to the company’s page, and the intro', async () => {
    open();
    await code();

    const links = screen
      .getAllByRole('link', { name: 'Minh Phát' })
      .filter((one) => !one.hasAttribute('aria-current'));
    expect(links.map((one) => one.getAttribute('href'))).toEqual([
      `/operator/clients/${DEMO_CODE}`,
    ]);
    expect(screen.queryByRole('link', { name: words.parts.cancel })).toBeNull();
    expect(bar()).toBeNull();
  });

  it('puts its four ticks in one section, under no title but the page’s', async () => {
    open();
    await code();

    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
    const section = screen.getAllByRole('checkbox')[0].closest('section');
    expect(section?.dataset.split).toBe('true');
    expect(section?.querySelectorAll('input[type="checkbox"]')).toHaveLength(4);
  });

  it('The company’s page opens from its row, titled by its name', async () => {
    openApp('/operator/clients', { operator: true });
    await pressCompanyCard(DEMO_CODE, words.operator.methodsButton);

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.methodsButton,
      }),
    ).toBeTruthy();
  });

  it('Each method is ticked as the company has it: the data set’s company all four, a company the console made code + password alone', async () => {
    const demo = open();
    expect((await code()).checked).toBe(true);
    expect((await email()).checked).toBe(true);
    expect((await qr()).checked).toBe(true);
    expect((await passkey()).checked).toBe(true);
    demo.unmount();

    const made = open({
      override: (api) => api.getClientSignInMethods.mockResolvedValue(NOW({ code: true })),
    });
    expect((await code()).checked).toBe(true);
    expect((await email()).checked).toBe(false);
    expect((await qr()).checked).toBe(false);
    expect((await passkey()).checked).toBe(false);
    made.unmount();
  });

  it('A save sends the four ticks with the version read, says saved, and opened again the page shows them', async () => {
    const first = open();
    await userEvent.click(await qr());
    await userEvent.click(save());

    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    expect(first.api.setClientSignInMethods).toHaveBeenCalledWith(DEMO_CODE, {
      methods: { code: true, email: true, qr: false, passkey: true },
      version: DEMO_MADE_TAG,
    });
    expect((await qr()).checked).toBe(false);

    await userEvent.click(await qr());
    await userEvent.click(save());
    await waitFor(() => expect(first.api.setClientSignInMethods).toHaveBeenCalledTimes(2));
    expect(first.api.setClientSignInMethods.mock.calls[1]?.[1].version).toMatch(ULID);
    first.unmount();

    // the same tab, opened again: the first save's ticks were then replaced by the second's
    open();
    expect((await qr()).checked).toBe(true);
  });

  it('shows the root’s save bar while a tick differs from what is saved, naming it, and Undo takes it away', async () => {
    open();
    await userEvent.click(await qr());

    const group = words.operator.methodsButton;
    expect(
      within(bar()!).getByText(
        words.settings.dirty
          .replace('{{count}}', '1')
          .replace('{{group}}', group)
          .replace('{{fields}}', words.operator.methodQr),
      ),
    ).toBeTruthy();
    await userEvent.click(await passkey());
    expect(
      within(bar()!).getByText(
        words.settings.dirtyMany
          .replace('{{count}}', '2')
          .replace('{{group}}', group)
          .replace('{{fields}}', `${words.operator.methodQr}, ${words.operator.methodPasskey}`),
      ),
    ).toBeTruthy();

    await userEvent.click(within(bar()!).getByRole('button', { name: words.settings.undo }));
    expect(bar()).toBeNull();
    expect((await qr()).checked).toBe(true);
    // a tick put back as it was needs no save either
    await userEvent.click(await qr());
    await userEvent.click(await qr());
    expect(bar()).toBeNull();
  });

  it('keeps the “Saved” mark by the title for four seconds, then takes it away', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    open();
    await userEvent.click(await qr());
    await userEvent.click(save());

    const mark = await screen.findByRole('status');
    expect(mark.textContent).toBe(words.settings.savedMark);
    expect(bar()).toBeNull();
    act(() => void vi.advanceTimersByTime(SAVED_SHOWN_MS + 100));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('With none ticked the save is held and the bar says why; one tick back opens it', async () => {
    const { api } = open();
    for (const method of [code, email, qr, passkey]) await userEvent.click(await method());

    expect(within(bar()!).getByText(words.operator.methodsNoWayIn)).toBeTruthy();
    expect((save() as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(save());
    expect(api.setClientSignInMethods).not.toHaveBeenCalled();
    expect((await code()).checked).toBe(false);

    await userEvent.click(await code());
    expect(screen.queryByText(words.operator.methodsNoWayIn)).toBeNull();
    expect((save() as HTMLButtonElement).disabled).toBe(false);
  });

  it('A save over a newer one keeps what was ticked and says so; their version is shown on a press', async () => {
    open({
      override: (api) =>
        api.setClientSignInMethods.mockResolvedValue({
          kind: 'conflict',
          current: NOW({ qr: true }, newVersion()),
        }),
    });
    await userEvent.click(await passkey());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.methodsConflict)).toBeTruthy();
    expect((await code()).checked).toBe(true);
    expect((await passkey()).checked).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: words.operator.ticksReload }));
    expect((await code()).checked).toBe(false);
    expect((await qr()).checked).toBe(true);
    expect(screen.queryByText(words.operator.methodsConflict)).toBeNull();
  });

  it('A failed save keeps the ticks, and says it did not save', async () => {
    open({ cue: 'setClientSignInMethods:503' });
    await userEvent.click(await qr());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.methodsFailed)).toBeTruthy();
    expect((await qr()).checked).toBe(false);
  });

  it('A 401 on the save opens the prompt over the page, the ticks kept', async () => {
    open({
      override: (api) => api.setClientSignInMethods.mockRejectedValue(new ApiError(401)),
    });
    await userEvent.click(await qr());
    await userEvent.click(save());

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
    expect((await qr()).checked).toBe(false);
  });

  it('An unknown code is not found, with the way back', async () => {
    openApp('/operator/clients/nobody/sign-in-methods', { operator: true });

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(wayBack(words.operator.back).getAttribute('href')).toBe('/operator/clients');
  });
});
