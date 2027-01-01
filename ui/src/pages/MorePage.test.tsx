import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { drawInFrame } from '../../tests/frame';
import { atWidth } from '../../tests/width';
import { draw } from '../../tests/render';
import { MorePage } from './MorePage';
import { DICTIONARIES, LANGUAGE_NAMES } from '../i18n';
import { PAGES } from '../nav';
import { keepTextSize } from '../textScale';
import { FrameContext, Shell } from '../frame/Shell';

const words = DICTIONARIES.en;
const brand = { name: 'Minh Phát', logo: null };

const more = (props: Partial<Parameters<typeof Shell>[0]> = {}) => {
  const onSignOut = vi.fn();
  draw(
    <Shell
      brand={brand}
      user="root"
      languages={['en']}
      onLanguage={vi.fn()}
      onSignOut={onSignOut}
      passwordPath="/password"
      {...props}
    >
      <MorePage home="/orders" />
    </Shell>,
  );
  return { onSignOut };
};

const main = () => within(document.querySelector('main')!);

// More is the phone's and the tablet's: the default PC width opens the first page instead.
beforeEach(() => atWidth('phone'));

describe('MorePage', () => {
  it('lists the pages the bar leaves out, then the person’s own links and sign-out', async () => {
    const { onSignOut } = more({ menuLinks: [{ to: '/mine', label: 'Mine' }] });

    expect(main().getByRole('heading', { level: 2 }).textContent).toBe(words.nav.more);
    const links = main().getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      words.nav.staff,
      words.nav.customers,
      words.nav.products,
      words.nav.settings,
      words.user.password,
      'Mine',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/staff',
      '/customers',
      '/products',
      '/settings',
      '/password',
      '/mine',
    ]);

    await userEvent.click(main().getByRole('button', { name: words.user.signOut }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it('draws its groups as plain rows, none in a panel of its own', () => {
    more({ menuLinks: [{ to: '/mine', label: 'Mine' }] });

    const rows = [
      ...main().getAllByRole('link'),
      main().getByRole('button', { name: words.user.signOut }),
    ];
    for (const row of rows) expect(row.parentElement?.className).not.toContain('framed');
  });

  it('draws no group with no row in it: two lines around nothing', () => {
    atWidth('rows');
    // two languages: their row is a phone's alone, so a tablet with no link of its own draws no group for it
    more({ menuLinks: [], passwordPath: undefined, languages: ['vi', 'en'] });

    expect(main().queryByText(words.user.language)).toBeNull();
    const groups = () => [...document.querySelectorAll('main [class*="group"]')];
    expect(groups().length).toBeGreaterThan(0);
    for (const group of groups()) expect(group.childElementCount).toBeGreaterThan(0);
  });

  it('says the running version at its foot when the shell is given a build, and nothing when it is not', async () => {
    const commit = '6165041c0ffee0123456789abcdef0123456789a';
    more();
    expect(main().queryByText(/^Version /)).toBeNull();
    cleanup();

    more({ build: commit });
    const version = main().getByText('Version 6165041');
    const signOut = main().getByRole('button', { name: words.user.signOut });
    expect(
      signOut.compareDocumentPosition(version) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    await user.click(version);
    expect(copy).toHaveBeenCalledWith(commit);
    expect(await main().findByText(words.operator.copied)).toBeTruthy();
  });

  it('lists another site’s link after the person’s own, as a real link in a new tab', () => {
    more({
      menuLinks: [
        { to: '/mine', label: 'Mine' },
        { href: 'https://site.example.test/', label: 'Site' },
      ],
    });

    const links = main().getAllByRole('link');
    expect(links.slice(-2).map((link) => link.textContent)).toEqual(['Mine', 'Site']);
    const site = main().getByRole('link', { name: 'Site' });
    expect(site.getAttribute('href')).toBe('https://site.example.test/');
    expect(site.getAttribute('target')).toBe('_blank');
    expect(site.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('with four pages or fewer, lists only the person’s own links and sign-out', () => {
    more({ pages: PAGES.slice(0, 4) });

    expect(
      main()
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([words.user.password]);
    expect(main().getByRole('button', { name: words.user.signOut })).toBeTruthy();
  });

  it('shows the language as a row first in the account group, below the sm break, and a choice changes it', async () => {
    const onLanguage = vi.fn();
    more({ languages: ['vi', 'en'], onLanguage });

    const row = main().getByRole('button', { name: new RegExp(words.user.language) });
    expect(row.className).toContain('mantine-hidden-from-sm');
    expect(within(row).getByRole('img', { name: LANGUAGE_NAMES.en })).toBeTruthy();
    expect(row.textContent).toContain(LANGUAGE_NAMES.en);
    expect(
      main()
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([`${words.user.language}${LANGUAGE_NAMES.en}`, words.user.signOut]);

    await userEvent.click(row);
    const sheet = await screen.findByRole('dialog', { name: words.user.language });
    const radios = within(sheet).getAllByRole('radio');
    expect(radios.map((radio) => radio.textContent)).toEqual([
      LANGUAGE_NAMES.vi,
      LANGUAGE_NAMES.en,
    ]);
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'true']);
    await userEvent.click(radios[0]);
    expect(onLanguage).toHaveBeenCalledExactlyOnceWith('vi');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows the text size on a phone only, one choice kept for the device: a press changes the scale at once, and the user menu shows the same', async () => {
    window.localStorage.removeItem('credo.textSize');
    more();
    const row = main().getByRole('radiogroup', { name: words.user.textSize });
    expect(within(row).getByRole('radio', { name: words.user.textSizes.normal })).toHaveProperty(
      'checked',
      true,
    );
    await userEvent.click(within(row).getByText(words.user.textSizes.large));
    expect(within(row).getByRole('radio', { name: words.user.textSizes.large })).toHaveProperty(
      'checked',
      true,
    );
    expect(document.documentElement.style.getPropertyValue('--credo-scale')).toBe('1.15');

    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    const sheet = screen.getByRole('dialog', { name: 'root' });
    expect(within(sheet).getByRole('radio', { name: words.user.textSizes.large })).toHaveProperty(
      'checked',
      true,
    );
    keepTextSize('normal');
  });

  it('shows no text size on a tablet', () => {
    atWidth('rows');
    more();
    expect(main().queryByRole('radiogroup', { name: words.user.textSize })).toBeNull();
  });

  it('the sheet’s close closes it and the language stays', async () => {
    const onLanguage = vi.fn();
    more({ languages: ['vi', 'en'], onLanguage });

    await userEvent.click(main().getByRole('button', { name: new RegExp(words.user.language) }));
    await userEvent.click(await screen.findByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(onLanguage).not.toHaveBeenCalled();
  });

  it('shows no language row for a company that offers one language', () => {
    more({ languages: ['en'] });

    expect(main().queryByRole('button', { name: new RegExp(words.user.language) })).toBeNull();
  });

  it('is drawn only inside the frame', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => draw(<MorePage home="/orders" />)).toThrow('inside the frame');
    quiet.mockRestore();
  });
});

describe('MorePage, its width and icons', () => {
  it('every row of both groups has an icon, and the groups are one column', () => {
    more({
      languages: ['vi', 'en'],
      menuLinks: [{ to: '/mine', label: 'Mine' }],
      passkeyPath: '/passkeys',
    });

    const rows = [...main().getAllByRole('link'), ...main().getAllByRole('button')];
    expect(rows.length).toBeGreaterThan(5);
    for (const row of rows) expect(row.querySelector('svg')).not.toBeNull();
    expect(document.querySelector('main .mantine-SimpleGrid-root')).toBeNull();
  });
});

describe('MorePage with a profile page', () => {
  it('lists the profile first, above the pages the bar leaves out, in place of the password and the passkeys, which its page holds; the user’s own links follow the pages', () => {
    more({
      profilePath: '/me',
      passkeyPath: '/passkeys',
      menuLinks: [{ to: '/mine', label: 'Mine' }],
    });

    const links = main().getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/me',
      '/staff',
      '/customers',
      '/products',
      '/settings',
      '/mine',
    ]);
    expect(links[0].textContent).toBe(words.user.profile);
    expect(main().getByRole('link', { name: words.user.profile })).toBeTruthy();
    expect(main().queryByRole('link', { name: words.user.password })).toBeNull();
    expect(main().queryByRole('link', { name: words.user.passkey })).toBeNull();
    expect(main().getByRole('button', { name: words.user.signOut })).toBeTruthy();
  });
});

describe('MorePage with a first row of no icon of its own', () => {
  it('draws the person icon on it', () => {
    atWidth('wide');
    const { body, leave } = drawInFrame(
      <MemoryRouter initialEntries={['/more']}>
        <FrameContext
          value={{
            pages: PAGES,
            links: [],
            top: [{ to: '/me', label: 'Me' }],
            languages: ['en'],
            onLanguage: vi.fn(),
            onSignOut: vi.fn(),
            morePath: '/more',
            pathname: '/more',
          }}
        >
          <MorePage home="/orders" />
        </FrameContext>
      </MemoryRouter>,
      false,
    );

    const row = within(body).getAllByRole('link')[0];
    expect(row.getAttribute('href')).toBe('/me');
    expect(row.querySelector('svg')).not.toBeNull();
    leave();
  });
});

describe('MorePage at a PC', () => {
  const atAPc = () => {
    atWidth('wide');
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        passwordPath="/password"
      >
        <Routes>
          <Route path="/orders" element={<p>the first page</p>} />
          <Route path="*" element={<MorePage home="/orders" />} />
        </Routes>
      </Shell>,
      'en',
      '/more',
    );
  };

  it('has no More: its address opens the person’s first page, and More is never drawn', () => {
    atAPc();

    expect(main().getByText('the first page')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: words.nav.more })).toBeNull();
  });

  it('reads the window it is drawn in: a phone frame inside a PC window draws More, a PC frame opens home', () => {
    const inFrame = (matches: boolean) =>
      drawInFrame(
        <MemoryRouter initialEntries={['/more']}>
          <FrameContext
            value={{
              pages: PAGES,
              links: [],
              languages: ['en'],
              onLanguage: vi.fn(),
              onSignOut: vi.fn(),
              morePath: '/more',
              pathname: '/more',
            }}
          >
            <Routes>
              <Route path="/orders" element={<p>the first page</p>} />
              <Route path="*" element={<MorePage home="/orders" />} />
            </Routes>
          </FrameContext>
        </MemoryRouter>,
        matches,
      );
    atWidth('wide');
    const phone = inFrame(false);
    expect(within(phone.body).getByRole('heading', { name: words.nav.more })).toBeTruthy();
    phone.leave();
    const pc = inFrame(true);
    expect(within(pc.body).getByText('the first page')).toBeTruthy();
    pc.leave();
  });

  it('keeps More on a tablet and on a phone', () => {
    for (const width of ['rows', 'phone'] as const) {
      cleanup();
      atWidth(width);
      more();
      expect(main().getByRole('heading', { level: 2, name: words.nav.more })).toBeTruthy();
    }
  });
});

describe('MorePage, the language row and the sign-out', () => {
  it('the language row ends in a chevron; sign-out is last, in a group of its own, with none', () => {
    more({ languages: ['vi', 'en'], menuLinks: [{ to: '/mine', label: 'Mine' }] });

    const language = main().getByRole('button', { name: new RegExp(words.user.language) });
    expect(language.querySelectorAll('svg')).toHaveLength(3);
    const signOut = main().getByRole('button', { name: words.user.signOut });
    expect(signOut.querySelectorAll('svg')).toHaveLength(1);
    const group = signOut.parentElement!;
    expect(group.querySelectorAll('button, a')).toHaveLength(1);
    expect(group.contains(language)).toBe(false);
  });
});
