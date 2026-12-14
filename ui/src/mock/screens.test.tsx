import { LANGUAGES } from '@credo/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { draw } from '../../tests/render';
import { DICTIONARIES } from '../i18n';
import { SCREENS } from './screens';

/** Every key of a dictionary, by its dotted path. */
const keysOf = (group: object, at = ''): string[] =>
  Object.entries(group).flatMap(([key, value]) =>
    typeof value === 'string' ? [`${at}${key}`] : keysOf(value as object, `${at}${key}.`),
  );

describe('the walk’s screens', () => {
  // One case a language, each with its own time limit: all of them in one case took 10 s of 5 under
  // act's parallel jobs.
  it.each(LANGUAGES)('Every screen reads fully in %s', (language) => {
    const keys = keysOf(DICTIONARIES.en);
    for (const screen of SCREENS) {
      for (const state of screen.states) {
        const { container, unmount } = draw(state.screen, language);
        const shown = container.textContent;

        expect(
          keys.filter((key) => shown.includes(key)),
          `${screen.number} ${state.id} ${language}`,
        ).toEqual([]);
        expect(shown.length, `${screen.number} ${state.id}`).toBeGreaterThan(0);
        unmount();
      }
    }
  });

  it('Draws a refused save and a refused logo, each with its own words, in both languages', () => {
    const stateOf = (id: string) => SCREENS[2].states.find((state) => state.id === id)!.screen;
    const drawn = (id: string, language: 'en' | 'vi') => {
      const { container, unmount } = draw(stateOf(id), language);
      const shown = container.textContent;
      unmount();
      return shown;
    };

    for (const language of LANGUAGES) {
      const words = DICTIONARIES[language].settings;
      expect(drawn('refused', language)).toContain(words.saveRefused);
      expect(drawn('logo-too-large', language)).toContain(
        words.logoTooLarge.replace('{{max}}', '200'),
      );
      expect(drawn('logo-not-image', language)).toContain(words.logoNotImage);
    }
    expect(drawn('logo-too-large', 'en')).not.toContain(DICTIONARIES.en.settings.saveRefused);
  });

  it('Draws screen 14’s formatted name with the fold open, as the walk opens it before typing there, and screen 13 with it closed', () => {
    const state = (id: string) => SCREENS[2].states.find((found) => found.id === id)!.screen;
    const words = DICTIONARIES.en.settings;

    const formatted = draw(state('formatted'));
    expect(screen.getByRole('textbox', { name: words.formattedName })).toBeDefined();
    formatted.unmount();
    draw(state('typed'));
    expect(screen.queryByRole('textbox', { name: words.formattedName })).toBeNull();
  });

  it('numbers piece 1’s screens as its walk does, screens 9 to 12 after them, and draws no operator screen', () => {
    expect(SCREENS.map((screen) => screen.number)).toEqual([1, 2, 3, 4, 5, 6, 9, 10, 11, 12]);
  });

  it('draws screen 9 in credo’s colour and in no company’s name', () => {
    const credo = '#3e618c';
    for (const number of [9]) {
      const found = SCREENS.find((screen) => screen.number === number)!;
      expect(
        found.states.map((state) => state.colour),
        `${number}`,
      ).toEqual(found.states.map(() => credo));
    }
    const unknown = draw(SCREENS.find((screen) => screen.number === 9)!.states[0].screen);

    expect(unknown.container.textContent).not.toContain('Minh Phát');
  });

  it('draws screen 10 with the header and the menu in white, and screen 11 with the menu as a strip', () => {
    const white = draw(SCREENS.find((screen) => screen.number === 10)!.states[0].screen);
    expect(white.container.querySelector('header')?.getAttribute('data-white')).toBe('true');
    expect(white.container.querySelector('nav[data-white]')).toBeTruthy();
    white.unmount();

    const strip = draw(SCREENS.find((screen) => screen.number === 11)!.states[0].screen);
    expect(strip.container.querySelector('nav[data-strip]')?.textContent).toBe('');
  });

  it('Draws the fresh company’s mark in its header, as the app does where no logo is uploaded', () => {
    const fresh = SCREENS[2].states.find((state) => state.id === 'empty')!.screen;
    const { container } = draw(fresh, 'en');

    const mark = container.querySelector('header img');
    expect(mark?.getAttribute('src')).toMatch(/^data:image\/svg\+xml;base64,/);
  });
});
