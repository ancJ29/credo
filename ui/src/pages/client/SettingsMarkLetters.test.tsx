import { DEMO_CODE, DEMO_CONFIG } from '@credo/shared/demo';
import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp } from '../../../tests/open';
import { DICTIONARIES } from '../../i18n';
import { atWidth } from '../../../tests/width';
import { drawnLogos } from '../../logoSet';

const words = DICTIONARIES.en.settings;

/** The company's app as the operator gave it letters, and no logo of its own. */
const lettered = (letters?: string) =>
  openApp('/settings/branding', {
    language: 'en',
    override: (api, original) => {
      api.getConfig.mockImplementation(async () => {
        const doc = await original.getConfig();
        return {
          ...doc,
          config: { ...doc.config, ...(letters === undefined ? {} : { markLetters: letters }) },
          pictures: { ...doc.pictures, logo: null, 'logo-on-colour': null },
        };
      });
    },
  });

describe('the letters the operator gave a company, in the company’s own app', () => {
  it('the header wears the two letters, the company’s own Branding draws no box for them, and its preview and tiles say them', async () => {
    lettered('TH');

    expect(
      await screen.findByText(words.picturesNoneLetters.replace('{{letters}}', 'TH')),
    ).toBeTruthy();
    expect(screen.queryByLabelText(words.markLetters)).toBeNull();
    const drawn = drawnLogos(DEMO_CONFIG.name, DEMO_CONFIG.colour, DEMO_CODE, 'TH');
    expect(document.querySelector('header img')?.getAttribute('src')).toBe(
      DEMO_CONFIG.whiteHeader ? drawn.logo : drawn.onColour,
    );
    expect(document.querySelector('[data-preview="header"] img')?.getAttribute('src')).toBe(
      DEMO_CONFIG.whiteHeader ? drawn.logo : drawn.onColour,
    );
  });

  it('a company given none draws what it drew before: the name’s letter, the same words', async () => {
    lettered();

    expect(await screen.findByText(words.picturesNone)).toBeTruthy();
    const drawn = drawnLogos(DEMO_CONFIG.name, DEMO_CONFIG.colour, DEMO_CODE);
    expect(document.querySelector('header img')?.getAttribute('src')).toBe(
      DEMO_CONFIG.whiteHeader ? drawn.logo : drawn.onColour,
    );
  });

  it('on a phone the preview’s row wears the letters, and the name’s letter where none was given', async () => {
    atWidth('phone');
    const first = lettered('TH');
    const row = await screen.findByRole('button', { name: new RegExp(words.preview) });
    expect(row.textContent).toContain('TH');
    first.unmount();

    lettered();
    const plain = await screen.findByRole('button', { name: new RegExp(words.preview) });
    expect(plain.textContent).toContain(DEMO_CONFIG.name.charAt(0).toUpperCase());
    expect(plain.textContent).not.toContain('TH');
  });
});
