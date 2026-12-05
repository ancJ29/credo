import { type ConfigDoc, settingsFileOf } from '@credo/shared';
import { DEMO_CODE } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES } from '../../i18n';
import { saveAs } from '../../saveAs';

vi.mock('../../saveAs', () => ({ saveAs: vi.fn() }));

const words = DICTIONARIES.en;
const NAME = 'Minh Phát';
const PATH = `/operator/clients/${DEMO_CODE}/settings-file`;
const open = (options: Parameters<typeof openApp>[1] = {}) =>
  openApp(PATH, { operator: true, ...options });

/** The settings as the page read them, the file's text made from them. */
const storedText = async (api: ReturnType<typeof open>['api']) => {
  const doc = (await api.getClientSettings.mock.results[0]?.value) as ConfigDoc;
  return settingsFileOf(doc.config, DEMO_CODE);
};

describe('a client’s settings as a file, for the operator', () => {
  beforeEach(() => {
    vi.mocked(saveAs).mockClear();
  });

  it('names the client in its title, says what it is for, and leads back to the client’s page', async () => {
    open();

    expect(
      await screen.findByRole('heading', {
        level: 2,
        name: words.operator.settingsFileTitle.replace('{{name}}', NAME),
      }),
    ).toBeTruthy();
    expect(
      screen.getByText(words.operator.settingsFileIntro.replaceAll('{{name}}', NAME)),
    ).toBeTruthy();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
    expect(screen.getByText(words.settings.file.copyLine)).toBeTruthy();
  });

  it('“Download .json” hands the browser the copy of the client’s stored settings, named for the client', async () => {
    const { api } = open();

    await userEvent.click(
      await screen.findByRole('button', { name: words.settings.file.download }),
    );

    expect(saveAs).toHaveBeenCalledOnce();
    const [blob, name] = vi.mocked(saveAs).mock.calls[0];
    expect(name).toBe(`${DEMO_CODE}-settings.json`);
    expect(blob.type).toBe('application/json');
    expect(await blob.text()).toBe(await storedText(api));
  });

  it('“Copy” puts the same text on the clipboard and says “Copied!”', async () => {
    const { api } = open();
    const user = userEvent.setup();
    const copied = vi.spyOn(navigator.clipboard, 'writeText');

    await user.click(
      await screen.findByRole('button', {
        name: `${words.settings.file.copy}: ${words.settings.file.copyAbout}`,
      }),
    );

    expect(copied).toHaveBeenCalledWith(await storedText(api));
    expect(
      screen.getByRole('button', {
        name: `${words.operator.copied}: ${words.settings.file.copyAbout}`,
      }),
    ).toBeDefined();
  });

  it('A code not in the list is said so, with the way back', async () => {
    openApp('/operator/clients/nobody/settings-file', { operator: true });

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(screen.getByRole('link', { name: words.operator.back }).getAttribute('href')).toBe(
      '/operator/clients',
    );
  });

  it('A 401 on the read opens the prompt over the page', async () => {
    open({ override: (spied) => spied.getClientSettings.mockRejectedValue(new ApiError(401)) });

    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });
});
