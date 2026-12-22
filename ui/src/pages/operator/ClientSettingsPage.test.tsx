import { ALL_SHOWN } from '@credo/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { DEMO_CODE, DEMO_CONFIG } from '@credo/shared/demo';
import { drawnLogos } from '../../logoSet';
import { openApp } from '../../../tests/open';
import { ApiError } from '../../api';
import { DICTIONARIES, LANGUAGE_NAMES } from '../../i18n';

const words = DICTIONARIES.en;
const NAME = 'Minh Phát';
const BRANDING = `/operator/clients/${DEMO_CODE}/branding`;
const LANGUAGES = `/operator/clients/${DEMO_CODE}/languages`;
const open = (path = BRANDING, options: Parameters<typeof openApp>[1] = {}) =>
  openApp(path, { operator: true, ...options });
const user = userEvent.setup({ delay: null });
const starting = (word: string) => new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const nameField = async () =>
  await screen.findByLabelText<HTMLInputElement>(starting(words.settings.name));
const save = () => userEvent.click(screen.getByRole('button', { name: words.settings.save }));

describe('a client’s Branding, set by the operator in its root’s place', () => {
  it('names the client in its title, says it is the root’s page saved in its place, leads back to the client’s page, and draws the client’s stored settings', async () => {
    open(BRANDING, {
      override: (spied) =>
        spied.getSettingsShown.mockResolvedValue({
          shown: { ...ALL_SHOWN, flow: false },
          version: null,
        }),
    });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.branding.name }),
    ).toBeTruthy();
    // the root may set it: the tag stands beside the title, and no line says whose account it is
    expect(await screen.findByText(words.settings.rootTag)).toBeTruthy();
    expect(screen.queryByText(/in place of the root/)).toBeNull();
    expect(
      screen
        .getAllByRole('link', { name: NAME })
        .filter((one) => !one.hasAttribute('aria-current'))
        .map((one) => one.getAttribute('href')),
    ).toEqual([`/operator/clients/${DEMO_CODE}`]);
    expect((await nameField()).value).toBe(DEMO_CONFIG.name);
  });

  it('draws no “Root” tag beside the title while the root may set all ten sections', async () => {
    const { api } = open();

    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.branding.name }),
    ).toBeTruthy();
    await waitFor(() => expect(api.getSettingsShown).toHaveBeenCalled());
    await nameField();
    expect(screen.queryByText(words.settings.rootTag)).toBeNull();
  });

  it('brings the save bar naming a change, and Save sends the client’s settings with this group’s fields changed over the version read; saved, “Saved” stands by the title', async () => {
    const { api } = open();
    const field = await nameField();
    const read = (await api.getClientSettings.mock.results[0]?.value) as { version: string };

    await user.type(field, ' Mới');
    await save();

    await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledOnce());
    expect(api.setClientSettings).toHaveBeenCalledWith(DEMO_CODE, {
      config: { ...DEMO_CONFIG, name: `${NAME} Mới` },
      version: read.version,
    });
    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.getByText(words.settings.savedMark)).toBeTruthy();
  });

  it('says a save over newer settings is refused, and its reload shows the newer', async () => {
    const { api } = open(BRANDING, { cue: 'setClientSettings:409' });
    await user.type(await nameField(), ' Mới');

    await save();

    expect(await screen.findByText(words.settings.conflict)).toBeTruthy();
    api.getClientSettings.mockImplementationOnce(async () => ({
      config: { ...DEMO_CONFIG, name: 'Newer' },
      version: 'v9',
      pictures: (await api.getClientSettings(DEMO_CODE)).pictures,
    }));
    await userEvent.click(screen.getByRole('button', { name: words.settings.conflictReload }));
    await waitFor(async () => expect((await nameField()).value).toBe('Newer'));
  });

  it('says a failure and keeps what was typed, a 400 that it is refused, and a 401 opens the prompt', async () => {
    const { api } = open();
    const field = await nameField();
    await user.type(field, ' Mới');

    api.setClientSettings.mockRejectedValueOnce(new ApiError(503));
    await save();
    expect(await screen.findByText(words.settings.saveFailed)).toBeTruthy();
    expect(field.value).toBe(`${NAME} Mới`);

    api.setClientSettings.mockRejectedValueOnce(new ApiError(400));
    await save();
    expect(await screen.findByText(words.settings.saveRefused)).toBeTruthy();

    api.setClientSettings.mockRejectedValueOnce(new ApiError(401));
    await save();
    expect(await screen.findByRole('dialog', { name: words.passkey.endedTitle })).toBeTruthy();
  });

  it('saves a logo at once through the operator’s call, and the tile says it is saved', async () => {
    const { api } = open();
    const logo = (await screen.findByText(words.settings.logoOnColour, { selector: 'p' }))
      .parentElement!;
    const content = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const file = new File([content], 'light.svg', { type: 'image/svg+xml' });

    await userEvent.upload(logo.querySelector<HTMLInputElement>('input[type="file"]')!, file);

    expect((await within(logo).findByRole('status')).textContent).toBe(words.settings.saved);
    expect(api.setClientPicture).toHaveBeenCalledWith(
      DEMO_CODE,
      'logo-on-colour',
      `data:image/svg+xml;base64,${btoa(content)}`,
      null,
      undefined,
    );
    expect(api.setClientSettings).not.toHaveBeenCalled();
  });
});

describe('the letters on a client’s logo, set by the operator', () => {
  const lettersField = async () =>
    await screen.findByLabelText<HTMLInputElement>(starting(words.settings.markLetters));
  const previewHeader = (container: HTMLElement) =>
    container.querySelector<HTMLElement>('[data-preview="header"]')!;

  it('draws the box in the console’s Branding with no hint under it, empty for a company given none', async () => {
    open();

    const field = await lettersField();

    expect(field.value).toBe('');
    expect(field.getAttribute('aria-describedby')).toBeNull();
  });

  it('shows what is typed in capitals, names it in the save bar, draws it in the pictures’ marks and the preview, and Save sends it', async () => {
    const { api } = open();
    const field = await lettersField();

    await user.type(field, 'th');

    expect(field.value).toBe('TH');
    expect(screen.getByTestId('save-bar').textContent).toContain('1');
    expect(screen.getByText(words.settings.edited)).toBeTruthy();
    expect(
      screen.getAllByRole('img', {
        name: words.settings.iconDrawnLetters.replace('{{letters}}', 'TH'),
      }),
    ).toHaveLength(2);

    await save();

    await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledOnce());
    expect(api.setClientSettings.mock.calls[0]?.[1].config).toEqual({
      ...DEMO_CONFIG,
      markLetters: 'TH',
    });
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
  });

  it('draws different tab and phone icons once saved, and emptying the box sends no letters and brings back the name’s letter', async () => {
    const { api } = open();
    const field = await lettersField();
    await user.type(field, 'th');
    await save();
    await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledOnce());
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
    const before = (await api.getClientSettings(DEMO_CODE)).pictures;
    expect(before['tab-icon']?.address).toMatch(/^data:image\/png/);

    await user.clear(field);
    expect(field.value).toBe('');
    await save();

    await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledTimes(2));
    const sent = api.setClientSettings.mock.calls[1]?.[1].config;
    expect(sent).toEqual(DEMO_CONFIG);
    expect('markLetters' in sent).toBe(true);
    expect(sent?.markLetters).toBeUndefined();
    const after = (await api.getClientSettings(DEMO_CODE)).pictures;
    expect(after['tab-icon']?.address).not.toBe(before['tab-icon']?.address);
  });

  it('tells a letter the app cannot draw and holds the save, the typed text staying in the box', async () => {
    const { api } = open();
    const field = await lettersField();

    await user.type(field, '@');

    expect(field.value).toBe('@');
    expect(await screen.findAllByText(words.settings.markLettersNone)).toHaveLength(2);
    expect(screen.getByRole('alert').textContent).toBe(words.settings.markLettersNone);
    await save();
    expect(api.setClientSettings).not.toHaveBeenCalled();
    expect(screen.getAllByRole('img', { name: words.settings.iconDrawn })).toHaveLength(2);
  });

  it('draws the letters in the preview where no picture is stored at all, with no note under the pictures', async () => {
    const { api, container } = open(BRANDING, {
      override: (spied, original) => {
        spied.getClientSettings.mockImplementation(async (code) => {
          const doc = await original.getClientSettings(code);
          return { ...doc, pictures: { ...doc.pictures, logo: null } };
        });
      },
    });
    const field = await lettersField();
    expect(screen.queryByText(/No images uploaded/)).toBeNull();

    await user.type(field, 'th');

    expect(screen.queryByText(/No images uploaded/)).toBeNull();
    expect(previewHeader(container).querySelector('img')?.getAttribute('src')).toBe(
      drawnLogos(DEMO_CONFIG.name, DEMO_CONFIG.colour, DEMO_CODE, 'TH')[
        DEMO_CONFIG.whiteHeader ? 'logo' : 'onColour'
      ],
    );
    expect(api.getClientSettings).toHaveBeenCalled();
  });
});

describe('a client’s Languages, set by the operator in its root’s place', () => {
  it('saves the languages and the default the same way', async () => {
    const { api } = open(LANGUAGES);
    expect(
      await screen.findByRole('heading', { level: 2, name: words.settings.group.languages.name }),
    ).toBeTruthy();

    await userEvent.click(
      await screen.findByRole('checkbox', { name: starting(LANGUAGE_NAMES.en) }),
    );
    await save();

    await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledOnce());
    expect(api.setClientSettings.mock.calls[0]?.[1].config).toEqual({
      ...DEMO_CONFIG,
      languages: ['vi'],
    });
    expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
  });
});

describe('a code that is no client', () => {
  it('is said so, with the way back', async () => {
    openApp('/operator/clients/nobody/branding', { operator: true });

    expect(await screen.findByText(words.operator.rootUnknown)).toBeTruthy();
    expect(screen.getByRole('link', { name: words.operator.back }).getAttribute('href')).toBe(
      '/operator/clients',
    );
  });
});

describe.each([
  { group: 'prices', field: 'prices', box: () => words.settings.prices.switch },
  { group: 'stock', field: 'stock', box: () => words.settings.stock.switch },
] as const)(
  'a client’s $group, set by the operator in its root’s place',
  ({ group, field, box }) => {
    const path = `/operator/clients/${DEMO_CODE}/${group}`;

    it('is the root’s own page, named by its section with the Root tag, and saves its one switch by the operator’s call, over the version read', async () => {
      const { api } = open(path, {
        override: (spied) =>
          spied.getSettingsShown.mockResolvedValue({
            shown: { ...ALL_SHOWN, flow: false },
            version: null,
          }),
      });
      expect(
        await screen.findByRole('heading', { level: 2, name: words.settings.group[group].name }),
      ).toBeTruthy();
      expect(await screen.findByText(words.settings.rootTag)).toBeTruthy();
      const read = (await api.getClientSettings.mock.results[0]?.value) as { version: string };
      const switchBox = await screen.findByRole<HTMLInputElement>('switch', { name: box() });
      expect(switchBox.checked).toBe(true);

      await userEvent.click(switchBox);
      await save();

      await waitFor(() => expect(api.setClientSettings).toHaveBeenCalledOnce());
      expect(api.setClientSettings).toHaveBeenCalledWith(DEMO_CODE, {
        config: { ...DEMO_CONFIG, [field]: false },
        version: read.version,
      });
      expect(await screen.findByText(words.settings.savedMark)).toBeTruthy();
      expect(api.saveConfig).not.toHaveBeenCalled();
    });
  },
);
