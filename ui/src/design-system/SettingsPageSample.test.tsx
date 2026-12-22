import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { SettingsPageStates } from './Pages';

const words = DICTIONARIES.en.settings;

const stateNamed = (name: string) => SettingsPageStates.find((state) => state.name === name)!.node;

/** A phone's width as the sample reads it: the window's media queries all match. */
const onPhone = () => {
  const original = window.matchMedia.bind(window);
  return vi
    .spyOn(window, 'matchMedia')
    .mockImplementation((query: string) => ({ ...original(query), matches: true }));
};

describe('the settings page’s Branding sample', () => {
  afterEach(() => vi.restoreAllMocks());

  it('on a PC the saved mark stands beside the title and the preview is on the page', () => {
    draw(stateNamed('Saved'));

    expect(screen.getByRole('status').textContent).toBe(words.savedMark);
    expect(screen.queryByRole('button', { name: words.preview })).toBeNull();
    expect(document.querySelector('[data-preview]')).not.toBeNull();
  });

  it('on a phone the preview is the title row’s act and opens in a drawer, the saved mark under the title', async () => {
    onPhone();
    draw(stateNamed('On a phone, saved'));

    expect(screen.getByRole('status').textContent).toBe(words.savedMark);
    await userEvent.click(screen.getByRole('button', { name: words.preview }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('on a phone before a save it draws no saved mark', () => {
    onPhone();
    draw(stateNamed('On a phone'));

    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: words.preview })).toBeTruthy();
  });
});
