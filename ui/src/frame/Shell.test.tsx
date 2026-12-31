import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES, LANGUAGE_NAMES } from '../i18n';
import { drawnLogos } from '../logoSet';
import { PAGES } from '../nav';
import { keepTextSize } from '../textScale';
import { Providers } from './Providers';
import { MemoryRouter } from 'react-router';
import { tenOf } from '../design-system/brandPalette';
import { onBrand } from '../design-system/onBrand';
import { HEADER_WASHES, PHONE_QUERY, TABLET_QUERY } from '../design-system/tokens';
import { PageFoot } from '../components/organisms/PageFoot';
import { HeaderBrand, type Look, Shell } from './Shell';

const words = DICTIONARIES.en;
const brand = { name: 'Minh Phát', logo: 'data:image/png;base64,AAAA', logoOnColour: null };

const shell = (
  languages: ('vi' | 'en')[],
  handlers = { onLanguage: vi.fn(), onSignOut: vi.fn() },
) =>
  draw(
    <Shell brand={brand} user="root" languages={languages} {...handlers}>
      <p>the page</p>
    </Shell>,
  );

const sideMenu = () => screen.getAllByRole('navigation', { name: words.nav.menu })[0];
const bar = () => screen.getAllByRole('navigation', { name: words.nav.menu })[1];

/** The shell drawn in a company's colour, with the variables the page's styles hold. */
const inColour = (colour: string) => {
  const drawn = render(
    <Providers colour={colour} language="en" test>
      <MemoryRouter initialEntries={['/settings']}>
        <Shell
          brand={brand}
          user="root"
          languages={['en']}
          onLanguage={vi.fn()}
          onSignOut={vi.fn()}
        >
          <p>the page</p>
        </Shell>
      </MemoryRouter>
    </Providers>,
  );
  const css = [...document.querySelectorAll('style')].map((style) => style.textContent).join('');
  const value = (name: string) => new RegExp(`--credo-${name}: ([^;]+);`).exec(css)?.[1];
  const result = { css, value, header: document.querySelector('header')!, menu: sideMenu() };
  return { ...result, drawn };
};

describe('the header and the menu follow the colour', () => {
  it('the header draws the header’s pick, the washes following', () => {
    for (const colour of ['#2f7d6d', '#d97757', '#ff0000', '#ffff00', '#ffbf00', '#9e2d20']) {
      const pick = onBrand(tenOf(colour), 'header');
      const { value, header, drawn } = inColour(colour);
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(pick.colour.slice(at, at + 2), 16));

      expect(value('on-header'), colour).toBe(pick.colour);
      expect(value('header-ground'), colour).toBe(
        `var(--mantine-color-brand-${pick.ink === 'white' ? pick.span[0] : 7})`,
      );
      expect(value('header-gradient'), colour).toBe(
        `linear-gradient(135deg, var(--mantine-color-brand-${pick.span[0]}) 0%, var(--mantine-color-brand-${pick.span.at(-1)}) 100%)`,
      );
      for (const [role, share] of Object.entries(HEADER_WASHES))
        expect(value(role), colour).toBe(`rgba(${r}, ${g}, ${b}, ${share / 100})`);
      expect(header.style.color, colour).toBe('var(--credo-on-header)');
      drawn.unmount();
    }
    // the light colour: dark text over the lighter shades, ending at its own colour
    const light = inColour('#d97757');
    expect(light.value('on-header')).toBe('#25130d');
    expect(light.value('header-ground')).toBe('var(--mantine-color-brand-7)');
    expect(light.value('header-gradient')).toContain('brand-5) 0%, var(--mantine-color-brand-7)');
    expect(light.value('header-hover')).toBe('rgba(37, 19, 13, 0.12)');
    light.drawn.unmount();
  });

  it('the menu draws the menu’s pick, its open page and hover washes following', () => {
    for (const colour of ['#2f7d6d', '#d97757', '#ff0000', '#ffff00', '#ffbf00', '#9e2d20']) {
      const pick = onBrand(tenOf(colour), 'menu');
      const { value, menu, drawn } = inColour(colour);
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(pick.colour.slice(at, at + 2), 16));

      expect(value('on-menu'), colour).toBe(pick.colour);
      expect(value('menu-gradient'), colour).toBe(
        `linear-gradient(180deg, var(--mantine-color-brand-${pick.span[0]}) 0%, var(--mantine-color-brand-${pick.span.at(-1)}) 100%)`,
      );
      expect(value('menu-hover'), colour).toBe(`rgba(${r}, ${g}, ${b}, 0.05)`);
      expect(value('menu-current'), colour).toBe(`rgba(${r}, ${g}, ${b}, 0.1)`);
      expect(menu.style.color, colour).toBe('var(--credo-on-menu)');
      drawn.unmount();
    }
    // amber is the one that leaves white: dark text on the menu's own shades 9 to 8, none moved
    const amber = inColour('#ffbf00');
    expect(amber.value('on-menu')).toBe('#1f1706');
    expect(amber.value('menu-gradient')).toContain('brand-9) 0%, var(--mantine-color-brand-8)');
    amber.drawn.unmount();
  });
});

describe('Shell', () => {
  it('shows the company’s name as the first heading, and a page in the middle', () => {
    shell(['en']);

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Minh Phát');
    expect(screen.getByText('the page')).toBeTruthy();
  });

  it('The header shows the company’s name beside its logo, the drawn one where it has none', () => {
    shell(['en']);

    const header = document.querySelector('header')!;
    expect(header.querySelector('img')?.getAttribute('src')).toBe(brand.logo);
    expect(within(header).getByRole('heading', { level: 1 }).textContent).toBe('Minh Phát');
    cleanup();

    draw(
      <Shell
        brand={{ name: 'Minh Phát', logo: null, drawn: drawnLogos('Minh Phát', '#b5472a') }}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
      >
        <p>the page</p>
      </Shell>,
    );
    const bare = document.querySelector('header')!;
    expect(bare.querySelector('img')?.getAttribute('src')).toBe(
      drawnLogos('Minh Phát', '#b5472a').onColour,
    );
    expect(bare.querySelector('img')?.style.width).toBe('36px');
  });

  it('the header’s flag button is 44 px tall below 1200 and 32 px (its class’s) from 1200', () => {
    shell(['en', 'vi']);
    expect(
      screen.getByRole('button', { name: words.user.language }).getAttribute('style') ?? '',
    ).not.toContain('height: var(--credo-press)');
    cleanup();
    atWidth('rows');
    shell(['en', 'vi']);
    const style =
      screen.getByRole('button', { name: words.user.language }).getAttribute('style') ?? '';
    expect(style).toContain('height: var(--credo-press)');
    expect(style).toContain('min-width: var(--credo-press)');
  });

  it('The brand stays at 600 beside the bold page titles', () => {
    shell(['en']);

    expect(screen.getByRole('heading', { level: 1 }).getAttribute('style')).toContain(
      'font-weight: 600',
    );
  });

  it('The header is one flat colour, the brand’s shade 7, and the menu is painted 180° from 9 to 8, in white text', () => {
    shell(['en']);

    const header = document.querySelector('header')!;
    expect(header.getAttribute('style')).toContain('var(--credo-header-ground)');
    expect(header.getAttribute('style')).not.toContain('gradient');
    expect(sideMenu().getAttribute('style')).toContain('var(--credo-menu-gradient)');
    expect(header.style.color).toBe('var(--credo-on-header)');
    expect(sideMenu().style.color).toBe('var(--credo-on-menu)');
    // for this colour the variables are the ones from before the rule: shade 7 flat (the doors keep the 7 to 9 sweep) and 9 to 8, in white
    const css = [...document.querySelectorAll('style')].map((style) => style.textContent).join('');
    expect(css).toContain('--credo-header-ground: var(--mantine-color-brand-7)');
    expect(css).toContain(
      '--credo-header-gradient: linear-gradient(135deg, var(--mantine-color-brand-7) 0%, var(--mantine-color-brand-9) 100%)',
    );
    expect(css).toContain(
      '--credo-menu-gradient: linear-gradient(180deg, var(--mantine-color-brand-9) 0%, var(--mantine-color-brand-8) 100%)',
    );
    expect(css).toContain('--credo-on-header: #ffffff;');
    expect(css).toContain('--credo-on-menu: #ffffff;');
    // 250 pixels wide as Mantine writes it (rem); the phone's bar one length, its own 32 px, the icon box grown by the scale, the safe area once.
    const rules = [...document.querySelectorAll('style')]
      .map((style) => style.textContent)
      .join('');
    expect(rules).toContain('--app-shell-navbar-width:calc(15.625rem');
    expect(rules).toContain(
      '--app-shell-footer-height:calc(32px + 32px * var(--credo-scale, 1) + env(safe-area-inset-bottom))',
    );
  });

  it('The menu’s labels are 14 px at 600, the phone’s bar has a line above and no shadow, the header has no shadow', () => {
    shell(['en']);

    const rules = [...document.querySelectorAll('style')]
      .map((style) => style.textContent)
      .join('');
    expect(rules).toContain('--credo-menu-size: 0.875rem;');
    expect(rules).toContain('--credo-weight-emphasis: 600;');

    const footer = bar().parentElement!;
    expect(footer.style.borderTop).toBe('var(--credo-bar-line)');
    expect(footer.style.boxShadow).toBe('');
    expect(document.querySelector('header')!.style.boxShadow).toBe('');
    expect(rules).toMatch(/--credo-bar-line: [^;]+;/);
    expect(rules).not.toMatch(/--credo-(bar|header)-shadow/);
  });

  it('One navigation named Menu a width: the side menu from 768, the bar below; the open page washed', () => {
    shell(['en']);

    expect(sideMenu().className).toContain('mantine-visible-from-sm');
    expect(bar().parentElement?.className).toContain('mantine-hidden-from-sm');
    const link = within(sideMenu()).getByRole('link', { name: words.nav.settings });
    expect(link.getAttribute('href')).toBe('/settings');
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(
      within(sideMenu()).getByRole('link', { name: words.nav.orders }).getAttribute('aria-current'),
    ).toBe(null);
  });

  it('The PC’s toggle is named by its act, hides and shows the menu, and tells the device', async () => {
    const onShown = vi.fn();
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        onShown={onShown}
      >
        <p>the page</p>
      </Shell>,
    );
    const hide = screen.getByRole('button', { name: words.nav.hideMenu });
    expect(hide.getAttribute('aria-expanded')).toBe('true');
    expect(hide.className).toContain('mantine-visible-from-sm');

    await userEvent.click(hide);
    const show = screen.getByRole('button', { name: words.nav.showMenu });
    expect(show.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getAllByRole('navigation', { name: words.nav.menu })).toHaveLength(1);
    expect(onShown).toHaveBeenLastCalledWith(false);

    await userEvent.click(show);
    expect(screen.getAllByRole('navigation', { name: words.nav.menu })).toHaveLength(2);
    expect(onShown).toHaveBeenLastCalledWith(true);
  });

  it('The menu starts hidden when the device kept it hidden', () => {
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        shown={false}
      >
        <p>the page</p>
      </Shell>,
    );

    expect(
      screen.getByRole('button', { name: words.nav.showMenu }).getAttribute('aria-expanded'),
    ).toBe('false');
    expect(screen.getAllByRole('navigation', { name: words.nav.menu })).toHaveLength(1);
  });

  it('the bar says a short word under each icon, the last page “More”', () => {
    shell(['en']);

    const links = within(bar()).getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      words.nav.short.home,
      words.nav.short.myDeliveries,
      words.nav.short.orders,
      words.nav.short.deliveries,
      words.nav.more,
    ]);
  });

  it('The bar holds the home page, the first three others in the menu’s order and More, each named, the open page marked', () => {
    shell(['en']);

    const links = within(bar()).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([
      words.nav.home,
      words.nav.myDeliveries,
      words.nav.orders,
      words.nav.deliveries,
      words.nav.more,
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/home',
      '/my-deliveries',
      '/orders',
      '/deliveries',
      '/more',
    ]);
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([
      null,
      null,
      null,
      null,
      'page',
    ]);
  });

  it('Settings is the menu’s last page, below one divider, and not in the phone’s bar', () => {
    shell(['en']);

    const side = sideMenu();
    const links = within(side).getAllByRole('link');
    expect(links.at(-1)?.getAttribute('href')).toBe('/settings');
    expect(within(side).getAllByRole('separator')).toHaveLength(1);
    expect(side.querySelector('[role="separator"]')?.nextElementSibling).toBe(links.at(-1));
    expect(
      within(bar())
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).not.toContain('/settings');
  });

  it('The bar marks the open page among the first three, and More only for a page past them', () => {
    const marked = (path: string) => {
      const { unmount } = draw(
        <Shell
          brand={brand}
          user="root"
          languages={['en']}
          onLanguage={vi.fn()}
          onSignOut={vi.fn()}
        >
          <p>the page</p>
        </Shell>,
        'en',
        path,
      );
      const open = within(bar())
        .getAllByRole('link')
        .filter((link) => link.getAttribute('aria-current') === 'page')
        .map((link) => link.getAttribute('aria-label'));
      unmount();
      return open;
    };

    expect(marked('/orders')).toEqual([words.nav.orders]);
    expect(marked('/staff')).toEqual([words.nav.more]);
    expect(marked('/settings/staff')).toEqual([words.nav.more]);
    expect(marked('/settings')).toEqual([words.nav.more]);
  });

  it('A person whose only page is Settings sees no divider above it', () => {
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        pages={PAGES.filter((page) => page.id === 'settings')}
      >
        <p>the page</p>
      </Shell>,
    );

    expect(within(sideMenu()).queryAllByRole('separator')).toHaveLength(0);
    expect(within(sideMenu()).getAllByRole('link')).toHaveLength(1);
  });

  it('The bar’s More goes to the address the app gives it', () => {
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        morePath="/operator/more"
      >
        <p>the page</p>
      </Shell>,
    );

    expect(within(bar()).getByRole('link', { name: words.nav.more }).getAttribute('href')).toBe(
      '/operator/more',
    );
  });

  it('The language is a header button over the company’s languages, the current one marked', async () => {
    const onLanguage = vi.fn();
    shell(['vi', 'en'], { onLanguage, onSignOut: vi.fn() });

    const button = screen.getByRole('button', { name: words.user.language });
    expect(button.textContent).toBe('');
    expect(within(button).getByRole('img', { name: LANGUAGE_NAMES.en })).toBeTruthy();
    expect(button.getAttribute('title')).toBe(LANGUAGE_NAMES.en);
    expect(button.className).toContain('mantine-visible-from-sm');
    await userEvent.click(button);
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([LANGUAGE_NAMES.vi, LANGUAGE_NAMES.en]);
    expect(items.map((item) => item.querySelector('svg')?.getAttribute('aria-label'))).toEqual([
      LANGUAGE_NAMES.vi,
      LANGUAGE_NAMES.en,
    ]);
    expect(
      screen.getByRole('menuitem', { name: LANGUAGE_NAMES.en }).getAttribute('aria-current'),
    ).toBe('true');
    expect(
      screen.getByRole('menuitem', { name: LANGUAGE_NAMES.vi }).getAttribute('aria-current'),
    ).toBe('false');
    await userEvent.click(screen.getByRole('menuitem', { name: LANGUAGE_NAMES.vi }));

    expect(onLanguage).toHaveBeenCalledExactlyOnceWith('vi');
  });

  it('The user’s menu no longer holds the language, and one language gives no button', async () => {
    shell(['vi', 'en']);
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    expect(screen.queryByRole('menuitem', { name: LANGUAGE_NAMES.vi })).toBeNull();
    cleanup();

    const onSignOut = vi.fn();
    shell(['en'], { onLanguage: vi.fn(), onSignOut });
    expect(screen.queryByRole('button', { name: words.user.language })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    await userEvent.click(screen.getByRole('menuitem', { name: words.user.signOut }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it('starts with the user’s menu open when asked', () => {
    draw(
      <Shell
        brand={{ name: 'Minh Phát', logo: null }}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        userMenuOpen
      >
        <p>the page</p>
      </Shell>,
    );

    expect(screen.getByRole('menuitem', { name: words.user.signOut })).toBeTruthy();
  });

  it('says the running version at the foot of the user’s menu when the shell is given a build, and nothing when it is not; a press copies the whole commit', async () => {
    const commit = '6165041c0ffee0123456789abcdef0123456789a';
    const bare = shell(['en']);
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    expect(screen.queryByText(/^Version /)).toBeNull();
    bare.unmount();

    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        build={commit}
      >
        <p>the page</p>
      </Shell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getByText('Version 6165041')).toBeTruthy();
    expect(
      within(menu)
        .getByText('Version 6165041')
        .compareDocumentPosition(within(menu).getByRole('menuitem', { name: words.user.signOut })) &
        Node.DOCUMENT_POSITION_PRECEDING,
    ).toBeTruthy();
    const user = userEvent.setup();
    const copy = vi.spyOn(navigator.clipboard, 'writeText');
    await user.click(within(menu).getByText('Version 6165041'));
    expect(copy).toHaveBeenCalledWith(commit);
  });

  it('lists another site’s link in the user’s menu as a real link in a new tab, and not in the phone’s sheet', async () => {
    draw(
      <Shell
        brand={brand}
        user="ops"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        menuLinks={[
          { to: '/mine', label: 'Mine' },
          { href: 'https://site.example.test/', label: 'Site' },
        ]}
      >
        <p>the page</p>
      </Shell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'ops' }));

    const site = screen.getByRole('menuitem', { name: 'Site' });
    expect(site.getAttribute('href')).toBe('https://site.example.test/');
    expect(site.getAttribute('target')).toBe('_blank');
    expect(site.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getByRole('menuitem', { name: 'Mine' }).getAttribute('href')).toBe('/mine');
    cleanup();

    atWidth('phone');
    draw(
      <Shell
        brand={brand}
        user="ops"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        menuLinks={[{ href: 'https://site.example.test/', label: 'Site' }]}
        userMenuOpen
      >
        <p>the page</p>
      </Shell>,
    );
    expect(screen.queryByText('Site')).toBeNull();
  });

  it('shows a badge beside the brand only when it is given one, as the operator’s frame does', () => {
    shell(['en']);
    expect(document.querySelector('header .mantine-Badge-root')).toBeNull();
    cleanup();

    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        badge="Operator"
      >
        <p>the page</p>
      </Shell>,
    );
    expect(document.querySelector('header .mantine-Badge-root')?.textContent).toBe('Operator');
  });

  it('lists the pages of the user’s own in the user’s menu, above sign-out, only when it is given some', async () => {
    shell(['en']);
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.signOut,
    ]);

    draw(
      <Shell
        brand={brand}
        user="ops"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        menuLinks={[{ to: '/mine', label: 'Mine' }]}
      >
        <p>the page</p>
      </Shell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'ops' }));
    const items = screen.getAllByRole('menuitem');
    expect(items.map((item) => item.textContent).slice(-2)).toEqual(['Mine', words.user.signOut]);
    expect(items.at(-2)?.getAttribute('href')).toBe('/mine');
  });

  it('C: The user’s menu lists the change-password link only where the app gives the page, and it opens that page', async () => {
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        userMenuOpen
      >
        <p>the page</p>
      </Shell>,
    );
    expect(screen.queryByRole('menuitem', { name: words.user.password })).toBeNull();
    cleanup();

    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        passwordPath="/password"
      >
        <p>the page</p>
      </Shell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    expect(screen.getByRole('menuitem', { name: words.user.password }).getAttribute('href')).toBe(
      '/password',
    );
  });

  it('The user’s menu lists the add-a-passkey link right after the password’s, only where the app gives the page, and it opens that page', async () => {
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        passwordPath="/password"
      >
        <p>the page</p>
      </Shell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    expect(screen.queryByRole('menuitem', { name: words.user.passkey })).toBeNull();
    cleanup();

    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        passwordPath="/password"
        passkeyPath="/passkeys"
      >
        <p>the page</p>
      </Shell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
    expect(screen.getByRole('menuitem', { name: words.user.passkey }).getAttribute('href')).toBe(
      '/passkeys',
    );
  });

  it('With a profile page the user’s menu lists it first and the phone’s sheet too; without one the menu is as it was', async () => {
    const props = { brand, user: 'root', languages: ['en' as const], onLanguage: vi.fn() };
    draw(
      <Shell
        {...props}
        onSignOut={vi.fn()}
        profilePath="/me"
        passwordPath="/password"
        passkeyPath="/passkeys"
      >
        <p>the page</p>
      </Shell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.profile,
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
    expect(screen.getByRole('menuitem', { name: words.user.profile }).getAttribute('href')).toBe(
      '/me',
    );
    cleanup();

    draw(
      <Shell {...props} onSignOut={vi.fn()} passwordPath="/password" passkeyPath="/passkeys">
        <p>the page</p>
      </Shell>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      words.user.password,
      words.user.passkey,
      words.user.signOut,
    ]);
  });

  const looked = (look: Look, shown = true) =>
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        shown={shown}
        look={look}
      >
        <p>the page</p>
      </Shell>,
    );
  it('A white header and menu drop the brand’s paint and take the grey ones, only when on', () => {
    shell(['en']);
    expect(document.querySelector('header')!.hasAttribute('data-white')).toBe(false);
    expect(sideMenu().hasAttribute('data-white')).toBe(false);
    cleanup();

    looked({ whiteHeader: true, whiteMenu: true, menuIcons: false });
    const header = document.querySelector('header')!;
    expect(header.getAttribute('data-white')).toBe('true');
    expect(header.getAttribute('style') ?? '').not.toContain('--credo-header-ground');
    expect(sideMenu().getAttribute('data-white')).toBe('true');
    expect(sideMenu().getAttribute('style') ?? '').not.toContain('gradient');
    cleanup();

    looked({ whiteHeader: true, whiteMenu: false, menuIcons: false });
    expect(document.querySelector('header')!.hasAttribute('data-white')).toBe(true);
    expect(sideMenu().hasAttribute('data-white')).toBe(false);
    expect(sideMenu().getAttribute('style')).toContain('gradient');
    cleanup();

    looked({ whiteHeader: false, whiteMenu: true, menuIcons: false });
    expect(document.querySelector('header')!.getAttribute('style')).toContain(
      'var(--credo-header-ground)',
    );
    expect(sideMenu().hasAttribute('data-white')).toBe(true);
  });

  it('The white header draws the company’s name with no inline colour, and the coloured header’s name inherits', () => {
    looked({ whiteHeader: true, whiteMenu: false, menuIcons: false });
    const white = screen.getByRole('heading', { level: 1 });
    expect(white.getAttribute('style') ?? '').not.toContain('color');
    cleanup();

    looked({ whiteHeader: false, whiteMenu: true, menuIcons: false });
    const coloured = screen.getByRole('heading', { level: 1 });
    expect(coloured.getAttribute('style')).toContain('inherit');
  });

  it('Icons on, the hidden PC menu leaves a strip of named icons; off, it hides whole', () => {
    looked({ whiteHeader: false, whiteMenu: false, menuIcons: false }, false);
    expect(screen.getAllByRole('navigation', { name: words.nav.menu })).toHaveLength(1);
    cleanup();

    looked({ whiteHeader: false, whiteMenu: false, menuIcons: true }, false);
    const strip = sideMenu();
    expect(strip.hasAttribute('data-strip')).toBe(true);
    expect(strip.className).toContain('mantine-visible-from-sm');
    const links = within(strip).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual(
      within(sideMenu())
        .getAllByRole('link')
        .map((link) => link.getAttribute('data-tip')),
    );
    expect(links).toHaveLength(PAGES.length);
    expect(links.every((link) => link.getAttribute('aria-label'))).toBe(true);
    expect(strip.textContent).toBe('');
    const rules = [...document.querySelectorAll('style')].map((one) => one.textContent).join('');
    expect(rules).toContain('--app-shell-navbar-width:calc(3.75rem');
    cleanup();

    looked({ whiteHeader: false, whiteMenu: false, menuIcons: true }, true);
    expect(sideMenu().hasAttribute('data-strip')).toBe(false);
    expect(within(sideMenu()).getByRole('link', { name: words.nav.settings }).textContent).toBe(
      words.nav.settings,
    );
  });
});

describe('HeaderBrand', () => {
  const FORMATTED = '<b>Minh</b><br><span style="color:#1d3557">Phát</span>';
  const drawn = (white: boolean) =>
    draw(
      <HeaderBrand name="Minh Phát" formatted={FORMATTED} white={white} />,
    ).container.querySelector('h1')!;

  it('on the coloured header the formatted name’s colours give way to its text colour, bold and break kept', () => {
    const title = drawn(false);

    expect(title.querySelector('[aria-hidden="true"]')!.innerHTML).toBe('<b>Minh</b><br>Phát');
    expect(title.querySelector('[style*="color: rgb(29, 53, 87)"]')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Minh Phát' })).toBeDefined();
  });

  it('on the white header the formatted name is drawn as typed', () => {
    const title = drawn(true);

    expect(title.querySelector('[aria-hidden="true"]')!.innerHTML).toBe(
      '<b>Minh</b><br><span style="color: rgb(29, 53, 87);">Phát</span>',
    );
  });

  it('the brand draws the logos as the header’s table says, beside the name, with an empty alt', () => {
    const pictures = (white: boolean) =>
      draw(
        <HeaderBrand name="Minh Phát" white={white} logo="/logo.png" logoOnColour="/light.png" />,
      ).container.querySelector('img');

    expect(pictures(false)?.getAttribute('src')).toBe('/light.png');
    expect(pictures(false)?.getAttribute('alt')).toBe('');
    cleanup();
    expect(pictures(true)?.getAttribute('src')).toBe('/logo.png');
    cleanup();
    const alone = draw(<HeaderBrand name="Minh Phát" white={false} logo="/logo.png" />);
    expect(alone.container.querySelector('img')?.getAttribute('src')).toBe('/logo.png');
    expect(screen.getByRole('heading', { level: 1, name: 'Minh Phát' })).toBeDefined();
  });

  it('where no formatted name is set the plain name is drawn as bare text, as before', () => {
    const { container } = draw(<HeaderBrand name="Minh Phát" white={false} />);

    expect(container.querySelector('h1')!.innerHTML).toBe('Minh Phát');
  });
});

describe('Shell, the formatted name', () => {
  it('the header draws the company’s formatted name, read by the plain name, and the plain name where none is set', () => {
    const formatted = { ...brand, formattedName: '<b>Minh</b><br>Phát', description: '' };
    const first = draw(
      <Shell
        brand={formatted}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
      >
        <p>the page</p>
      </Shell>,
    );
    expect(first.container.querySelector('header [aria-hidden="true"] b')?.textContent).toBe(
      'Minh',
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Minh Phát' })).toBeDefined();
    cleanup();

    const plain = shell(['en']);
    expect(plain.container.querySelector('header h1')?.innerHTML).toBe('Minh Phát');
  });
});

describe('the side menu on a tablet', () => {
  const realMatchMedia = window.matchMedia.bind(window);
  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });

  it('starts closed whatever the device kept, its button opens it for the visit, and the device is not told', async () => {
    window.matchMedia = vi.fn((query: string) => ({
      ...realMatchMedia(query),
      matches: query === TABLET_QUERY,
    }));
    const onShown = vi.fn();
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        shown
        onShown={onShown}
      >
        <p>the page</p>
      </Shell>,
    );
    expect(screen.getAllByRole('navigation', { name: words.nav.menu })).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: words.nav.showMenu }));
    expect(screen.getAllByRole('navigation', { name: words.nav.menu })).toHaveLength(2);
    expect(onShown).not.toHaveBeenCalled();
  });
});

describe('the user’s menu on a phone', () => {
  const realMatchMedia = window.matchMedia.bind(window);
  afterEach(() => {
    window.matchMedia = realMatchMedia;
  });
  const onAPhone = () => {
    window.matchMedia = vi.fn((query: string) => ({
      ...realMatchMedia(query),
      matches: query === PHONE_QUERY,
    }));
  };

  it('opens as a bottom sheet of its rows instead of the popover, and a row does its act and closes it', async () => {
    onAPhone();
    const onSignOut = vi.fn();
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={onSignOut}
        passwordPath="/password"
      >
        <p>the page</p>
      </Shell>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    const sheet = screen.getByRole('dialog', { name: 'root' });
    expect(screen.queryByRole('menuitem')).toBeNull();
    expect(
      within(sheet).getByRole('link', { name: words.user.password }).getAttribute('href'),
    ).toBe('/password');

    await userEvent.click(within(sheet).getByRole('button', { name: words.user.signOut }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it('starts open when asked, and closes by its close button', async () => {
    onAPhone();
    draw(
      <Shell
        brand={brand}
        user="root"
        languages={['en']}
        onLanguage={vi.fn()}
        onSignOut={vi.fn()}
        userMenuOpen
      >
        <p>the page</p>
      </Shell>,
    );
    expect(screen.getByRole('dialog', { name: 'root' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: words.parts.close }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('the user menu’s text size row sets the scale on the window’s root, and the choice is kept', async () => {
    onAPhone();
    window.localStorage.removeItem('credo.textSize');
    shell(['en']);
    await userEvent.click(screen.getByRole('button', { name: 'root' }));
    const sheet = screen.getByRole('dialog', { name: 'root' });
    await userEvent.click(within(sheet).getByText(words.user.textSizes.larger));
    expect(document.documentElement.style.getPropertyValue('--credo-scale')).toBe('1.3');
    expect(document.documentElement.style.fontSize).toBe('130%');
    expect(window.localStorage.getItem('credo.textSize')).toBe('larger');
    await userEvent.click(within(sheet).getByText(words.user.textSizes.normal));
    expect(document.documentElement.style.getPropertyValue('--credo-scale')).toBe('');
    keepTextSize('normal');
  });

  it('the header’s tag is drawn on a phone at every text size but the largest, which has no room for it, and always on a PC', () => {
    const tagged = () =>
      draw(
        <Shell
          brand={brand}
          user="root"
          languages={['en']}
          onLanguage={vi.fn()}
          onSignOut={vi.fn()}
          badge="Operator"
        >
          <p>the page</p>
        </Shell>,
      );
    const tag = () => document.querySelector('header .mantine-Badge-root')?.textContent ?? null;
    onAPhone();
    keepTextSize('large');
    tagged();
    expect(tag()).toBe('Operator');
    cleanup();
    keepTextSize('larger');
    tagged();
    expect(tag()).toBeNull();
    cleanup();
    window.matchMedia = realMatchMedia;
    tagged();
    expect(tag()).toBe('Operator');
    keepTextSize('normal');
  });

  it('the phone’s bar at each text size: its icons grow by the scale, its height is one length with the safe area once, and it carries no zoom', () => {
    onAPhone();
    for (const [size, icon] of [
      ['normal', '26'],
      ['large', '30'],
      ['larger', '34'],
    ] as const) {
      act(() => keepTextSize(size));
      const { unmount } = shell(['en']);
      const footer = bar().parentElement!;
      const icons = [...bar().querySelectorAll('svg')];
      expect(icons).toHaveLength(5);
      for (const svg of icons) expect(svg.getAttribute('width'), size).toBe(icon);
      expect(footer.style.zoom).toBe('');
      // one length, read by the footer and the page's foot reserve
      expect(footer.style.height).toBe('');
      const css = [...document.querySelectorAll('style')]
        .map((style) => style.textContent)
        .join('');
      expect(css).toContain(
        '--app-shell-footer-height:calc(32px + 32px * var(--credo-scale, 1) + env(safe-area-inset-bottom))',
      );
      unmount();
    }
    keepTextSize('normal');
  });
});

describe('a page with a foot of its own', () => {
  const frame = (page: ReactNode) => (
    <Shell brand={brand} user="root" languages={['en']} onLanguage={vi.fn()} onSignOut={vi.fn()}>
      {page}
    </Shell>
  );
  const bars = () => screen.getAllByRole('navigation', { name: words.nav.menu }).length;

  it('leaves the bar out under it while its foot is drawn, the side menu alone, and has the bar back as the foot goes or where there is none', () => {
    atWidth('phone');
    const { rerender } = draw(frame(<p>the page</p>));
    expect(bars()).toBe(2);

    rerender(frame(<PageFoot main={<button>Save</button>} />));
    expect(bars()).toBe(1);

    rerender(frame(<p>the page</p>));
    expect(bars()).toBe(2);
  });

  it('keeps the bar where the foot is not pinned, a tablet’s or a computer’s being in the page', () => {
    draw(frame(<PageFoot main={<button>Save</button>} />));

    expect(bars()).toBe(2);
  });
});

describe('the company’s bar on a phone', () => {
  const at = (path: string) =>
    draw(
      <Shell brand={brand} user="root" languages={['en']} onLanguage={vi.fn()} onSignOut={vi.fn()}>
        <p>the page</p>
      </Shell>,
      'en',
      path,
    );
  /** The header as drawn, and the height the frame tells a page's sticky head. */
  const held = () => ({
    header: document.querySelector('header') !== null,
    height: /--app-shell-header-height:\s*([^;]+);/.exec(
      [...document.querySelectorAll('style')].map((style) => style.textContent).join(''),
    )?.[1],
  });

  it('stands on the menu’s own pages, `/` and More, and takes no height anywhere else, the bottom bar staying', () => {
    atWidth('phone');
    for (const path of ['/', '/more', ...PAGES.map((page) => page.path)]) {
      const { unmount } = at(path);
      expect(held().header, path).toBe(true);
      expect(held().height, path).toContain('3.5rem');
      unmount();
    }
    for (const path of ['/orders/new', '/customers/1', '/settings/orders', '/me', '/password']) {
      const { unmount } = at(path);
      expect(held().header, path).toBe(false);
      expect(held().height, path).toContain('0rem');
      expect(screen.getAllByRole('navigation', { name: words.nav.menu }), path).toHaveLength(2);
      unmount();
    }
  });

  it('is on every page from a tablet’s width', () => {
    atWidth('rows');
    at('/orders/new');
    expect(held().header).toBe(true);
  });
});
