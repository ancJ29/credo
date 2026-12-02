import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { openApp, person } from '../../../tests/open';
import { atWidth } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const lan = person('EMP-0001').code;
const main = () => within(document.querySelector('main')!);

describe('the own pages on a phone', () => {
  it.each([
    ['/password', words.ownPassword.title],
    ['/passkeys', words.ownPasskeys.title],
    ['/passkey', words.ownPasskey.title],
  ])('28: %s has a title row with the way back to More, over the title', async (path, title) => {
    atWidth('phone');
    openApp(path, { as: lan });

    expect(await screen.findByRole('heading', { level: 2, name: title })).toBeTruthy();
    expect(main().getByRole('link', { name: words.nav.more }).getAttribute('href')).toBe('/more');
  });

  it('28: a PC keeps the title alone, with no way back', async () => {
    openApp('/password', { as: lan });

    expect(
      await screen.findByRole('heading', { level: 2, name: words.ownPassword.title }),
    ).toBeTruthy();
    expect(main().queryByRole('link', { name: words.nav.more })).toBeNull();
  });
});
