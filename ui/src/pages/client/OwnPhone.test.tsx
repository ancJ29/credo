import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../api';
import { openApp, person } from '../../../tests/open';
import { atWidth, hideByWidthNow } from '../../../tests/width';
import { DICTIONARIES } from '../../i18n';

const words = DICTIONARIES.en;
const lan = person('EMP-0001').code;
const main = () => within(document.querySelector('main')!);

// These screens draw both forms of an act or a head; the stylesheet hides one, so the test does as well.
beforeEach(hideByWidthNow);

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

describe('the own passkeys page, the add', () => {
  it('29: on a phone the add is the title row’s last icon, in the brand’s colour, and no button stands in the page', async () => {
    atWidth('phone');
    openApp('/passkeys', { as: lan });

    const add = await screen.findByRole('link', { name: words.ownPasskey.submit });
    expect(add.getAttribute('href')).toBe('/passkey');
    expect(add.textContent).toBe('');
    expect(main().getAllByRole('link', { name: words.ownPasskey.submit })).toHaveLength(1);
  });

  it('29: on a PC the add is a button beside the title; the empty line is the empty state', async () => {
    openApp('/passkeys', {
      as: lan,
      override: (spied) => {
        spied.ownPasskeys.mockResolvedValue([]);
      },
    });

    const add = await screen.findByRole('link', { name: words.ownPasskey.submit });
    expect(add.textContent).toBe(words.ownPasskey.submit);
    expect(add.getAttribute('data-meaning')).toBe('main');
    expect(screen.getByRole('status').textContent).toBe(words.ownPasskeys.none);
  });

  it('29: where passkeys are off there is no add', async () => {
    openApp('/passkeys', {
      as: lan,
      override: (spied) => {
        spied.ownPasskeys.mockRejectedValue(new ApiError(404));
      },
    });

    await screen.findByText(words.ownPasskey.off);
    expect(screen.queryByRole('link', { name: words.ownPasskey.submit })).toBeNull();
  });
});

describe('the own password page, the update button', () => {
  it('30: on a phone it is full width; on a PC it is the width of its words', async () => {
    atWidth('phone');
    openApp('/password', { as: lan });
    const phoneButton = await screen.findByRole('button', { name: words.ownPassword.submit });
    expect(phoneButton.style.width).toBe('100%');
  });

  it('30: on a PC it keeps the width of its words', async () => {
    openApp('/password', { as: lan });
    const button = await screen.findByRole('button', { name: words.ownPassword.submit });
    expect(button.style.width).toBe('fit-content');
  });
});

describe('the own pages’ titles', () => {
  it.each(['en', 'vi'] as const)(
    '31: each page is titled by the name of the row that opens it (%s)',
    (language) => {
      const dictionary = DICTIONARIES[language];

      expect(dictionary.ownPassword.title).toBe(dictionary.user.password);
      expect(dictionary.ownPasskeys.title).toBe(dictionary.user.passkey);
    },
  );
});
