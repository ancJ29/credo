import { NO_PICTURES, settingsFileOf, type TenantConfig } from '@credo/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { saveAs } from '../saveAs';
import { Settings } from './Settings';

vi.mock('../saveAs', () => ({ saveAs: vi.fn() }));

const config: TenantConfig = {
  name: 'Minh Phát',
  colour: '#2f7d6d',
  whiteHeader: false,
  whiteMenu: false,
  menuIcons: false,
  languages: ['vi', 'en'],
  defaultLanguage: 'vi',
  formattedName: '',
  description: '',
};

const page = (more: Partial<Parameters<typeof Settings>[0]> = {}) =>
  draw(
    <Settings
      status="ready"
      group="file"
      config={config}
      code="minh-phat"
      outcome={null}
      saving={false}
      onSave={vi.fn()}
      onRetry={vi.fn()}
      onReload={vi.fn()}
      pictures={NO_PICTURES}
      onPicture={vi.fn()}
      pictureOutcome={null}
      {...more}
    />,
  );

const words = DICTIONARIES.en;

describe('the settings file page', () => {
  beforeEach(() => {
    vi.mocked(saveAs).mockClear();
  });

  it('/settings/file opens the page: its title, the way back to Settings, the copy’s line', () => {
    page();

    expect(
      screen.getByRole('heading', { level: 2, name: words.settings.group.file.name }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: words.settings.title }).getAttribute('href')).toBe(
      '/settings',
    );
    expect(
      screen.getByRole('heading', { level: 3, name: words.settings.file.copyTitle }),
    ).toBeTruthy();
    expect(screen.getByText(words.settings.file.copyLine)).toBeTruthy();
  });

  it('“Download .json” hands the browser the copy of the stored settings, named for the company, never what is typed and unsaved in Branding', async () => {
    page({ typed: { ...config, name: 'Typed, not saved' } });

    await userEvent.click(screen.getByRole('button', { name: words.settings.file.download }));

    expect(saveAs).toHaveBeenCalledOnce();
    const [blob, name] = vi.mocked(saveAs).mock.calls[0];
    expect(name).toBe('minh-phat-settings.json');
    expect(blob.type).toBe('application/json');
    const text = await blob.text();
    expect(text).toBe(settingsFileOf(config, 'minh-phat'));
    expect(text).not.toContain('Typed, not saved');
  });

  it('“Copy” puts the same text on the clipboard and says “Copied!”', async () => {
    page();
    const user = userEvent.setup();
    const copied = vi.spyOn(navigator.clipboard, 'writeText');

    await user.click(
      screen.getByRole('button', {
        name: `${words.settings.file.copy}: ${words.settings.file.copyAbout}`,
      }),
    );

    expect(copied).toHaveBeenCalledWith(settingsFileOf(config, 'minh-phat'));
    expect(
      screen.getByRole('button', {
        name: `${words.operator.copied}: ${words.settings.file.copyAbout}`,
      }),
    ).toBeDefined();
  });
});
