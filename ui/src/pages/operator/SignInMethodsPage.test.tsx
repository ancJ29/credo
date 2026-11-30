import { DEMO_CODE } from '@credo/shared/demo';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';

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
const save = () => screen.getByRole('button', { name: words.operator.methodsSave });

const NOW = (over: object, version: string | null = null) => ({
  methods: { code: false, email: false, qr: false, passkey: false, ...over },
  version,
});

describe('what credo’s operator sets as a company’s sign-in methods', () => {
  it('has a way back above the title, the intro under it and a Cancel at the foot', async () => {
    open();
    await code();

    expect(
      screen
        .getAllByRole('link', { name: words.nav.clients })
        .filter((one) => !one.hasAttribute('aria-current'))[0]
        ?.getAttribute('href'),
    ).toBe('/operator/clients');
    expect(
      screen.getByText(words.operator.methodsIntro.replace('{{name}}', 'Minh Phát')),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: words.parts.cancel })).toBeTruthy();
  });

  it('The company’s page opens from its row and names the company', async () => {
    openApp('/operator/clients', { operator: true });
    const link = await screen.findByRole('link', {
      name: `${words.operator.methodsButton}: ${DEMO_CODE}`,
    });
    await userEvent.click(link);

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.methodsTitle.replace('{{name}}', 'Minh Phát'),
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

    expect(await screen.findByText(words.operator.methodsSaved)).toBeTruthy();
    expect(first.api.setClientSignInMethods).toHaveBeenCalledWith(DEMO_CODE, {
      methods: { code: true, email: true, qr: false, passkey: true },
      version: null,
    });
    expect((await qr()).checked).toBe(false);

    await userEvent.click(await qr());
    await userEvent.click(save());
    await waitFor(() => expect(first.api.setClientSignInMethods).toHaveBeenCalledTimes(2));
    expect(first.api.setClientSignInMethods.mock.calls[1]?.[1].version).toMatch(/^[0-9a-f]{64}$/);
    first.unmount();

    // the same tab, opened again: the first save's ticks were then replaced by the second's
    open();
    expect((await qr()).checked).toBe(true);
  });

  it('A save with none ticked says so in one line, and sends nothing', async () => {
    const { api } = open();
    for (const method of [code, email, qr, passkey]) await userEvent.click(await method());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.methodsNoWayIn)).toBeTruthy();
    expect(api.setClientSignInMethods).not.toHaveBeenCalled();
    expect((await code()).checked).toBe(false);
  });

  it('A 400 from the back end shows the same line', async () => {
    open({
      override: (api) => api.setClientSignInMethods.mockRejectedValue(new ApiError(400, true)),
    });
    await userEvent.click(await qr());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.methodsNoWayIn)).toBeTruthy();
  });

  it('A save over a newer one shows the methods as they are now, and says so', async () => {
    open({
      override: (api) =>
        api.setClientSignInMethods.mockResolvedValue({
          kind: 'conflict',
          current: NOW({ code: true, qr: true }, 'a'.repeat(64)),
        }),
    });
    await userEvent.click(await passkey());
    await userEvent.click(save());

    expect(await screen.findByText(words.operator.methodsConflict)).toBeTruthy();
    expect((await qr()).checked).toBe(true);
    expect((await passkey()).checked).toBe(false);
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
    expect(screen.getByRole('link', { name: words.operator.back }).getAttribute('href')).toBe(
      '/operator/clients',
    );
  });
});
