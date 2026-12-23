import { ALL_SHOWN, STARTING_SHOWN, type TenantConfig, type UserView } from '@credo/shared';
import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { draw } from '../../tests/render';
import { atWidth } from '../../tests/width';
import { DICTIONARIES } from '../i18n';
import { FrameContext } from '../frame/Shell';
import { PAGES } from '../nav';
import { GroupHeading, SettingsLanding } from './SettingsLanding';

const words = DICTIONARIES.en.settings;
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

const landing = () => <SettingsLanding config={config} unsaved={[]} />;

const root: UserView = { name: 'root', root: true, permissions: {} };
const CLOSED = Object.fromEntries(Object.keys(ALL_SHOWN).map((id) => [id, false])) as Record<
  keyof typeof ALL_SHOWN,
  boolean
>;
const tenOpen = () => <SettingsLanding config={config} unsaved={[]} user={root} />;

const headings = () => screen.getAllByRole('heading', { level: 3 });

describe('SettingsLanding', () => {
  it('on a phone, opened by a row of the More page, has More before its title, at the list title’s size', () => {
    atWidth('phone');
    draw(
      <FrameContext
        value={{
          pages: PAGES,
          links: [],
          languages: ['en'],
          onLanguage: vi.fn(),
          onSignOut: vi.fn(),
          morePath: '/more',
          pathname: '/settings',
        }}
      >
        {landing()}
      </FrameContext>,
      'en',
      '/settings',
    );

    expect(screen.getByRole('link', { name: 'More' }).getAttribute('href')).toBe('/more');
    expect(
      screen.getByRole('heading', { level: 2, name: 'Settings' }).getAttribute('style'),
    ).toContain('--title-fz: 1.625rem');
  });

  it('drawn outside the frame has no way back to More', () => {
    atWidth('phone');
    draw(landing(), 'en', '/settings');

    expect(screen.queryByRole('link', { name: 'More' })).toBeNull();
  });

  it('draws each group’s heading in small grey capitals at every width', () => {
    atWidth('phone');
    const phone = draw(tenOpen(), 'en', '/settings');
    expect(headings().map((heading) => heading.getAttribute('style') ?? '')[0]).toContain(
      'text-transform: uppercase',
    );
    phone.unmount();

    atWidth('rows');
    draw(tenOpen(), 'en', '/settings');

    expect(headings()[0].getAttribute('style') ?? '').toContain('text-transform: uppercase');
  });

  it('draws a group heading at the level it is given, level 3 where none is', () => {
    const { unmount } = draw(<GroupHeading>Three</GroupHeading>, 'en', '/settings');
    expect(screen.getByRole('heading', { level: 3, name: 'Three' })).toBeTruthy();
    unmount();

    draw(<GroupHeading order={4}>Four</GroupHeading>, 'en', '/settings');
    expect(screen.getByRole('heading', { level: 4, name: 'Four' })).toBeTruthy();
  });

  it('draws one plain group of rows with no label where four of the sections that save the settings are open', () => {
    draw(
      <SettingsLanding config={config} unsaved={[]} shown={{ ...ALL_SHOWN, reconcile: false }} />,
      'en',
      '/settings',
    );

    expect(screen.queryAllByRole('heading', { level: 3 })).toEqual([]);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/settings/branding',
      '/settings/languages',
      '/settings/prices',
      '/settings/stock',
    ]);
    const rows = screen.getAllByRole('link');
    expect(new Set(rows.map((row) => row.parentElement)).size).toBe(1);
  });

  it('draws the four groups under their labels, in order, the rows of each in one column, where five or more are open', () => {
    draw(tenOpen(), 'en', '/settings');

    expect(headings().map((heading) => heading.textContent)).toEqual([
      words.groupsCompany,
      words.groupsPeople,
      words.groupsOrders,
      words.groupsProducts,
    ]);
    const groups = headings().map((heading) => heading.closest('section')!);
    expect(
      groups.map((group) =>
        within(group)
          .getAllByRole('link')
          .map((link) => link.getAttribute('href')),
      ),
    ).toEqual([
      ['/settings/branding', '/settings/languages'],
      ['/settings/staff', '/settings/customers'],
      ['/settings/orders', '/settings/deliveries', '/settings/reconcile', '/settings/flow'],
      ['/settings/products', '/settings/prices', '/settings/stock'],
    ]);
    expect(
      groups.every(
        (group) =>
          new Set(
            within(group)
              .getAllByRole('link')
              .map((l) => l.parentElement),
          ).size === 1,
      ),
    ).toBe(true);
  });

  it('leaves out a group with nothing open in it', () => {
    draw(
      <SettingsLanding
        config={config}
        unsaved={[]}
        user={root}
        shown={{
          ...CLOSED,
          branding: true,
          languages: true,
          staff: true,
          customers: true,
          products: true,
        }}
      />,
      'en',
      '/settings',
    );

    expect(headings().map((heading) => heading.textContent)).toEqual([
      words.groupsCompany,
      words.groupsPeople,
      words.groupsProducts,
    ]);
  });

  it('draws two to four open sections as one group with no label, and none open as the title alone', () => {
    const three = draw(
      <SettingsLanding
        config={config}
        unsaved={[]}
        user={root}
        shown={{ ...CLOSED, branding: true, orders: true, stock: true }}
      />,
      'en',
      '/settings',
    );
    expect(screen.queryAllByRole('heading', { level: 3 })).toEqual([]);
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/settings/branding',
      '/settings/orders',
      '/settings/stock',
    ]);
    three.unmount();

    draw(
      <SettingsLanding config={config} unsaved={[]} user={root} shown={CLOSED} />,
      'en',
      '/settings',
    );
    expect(screen.getByRole('heading', { level: 2, name: words.title })).toBeTruthy();
    expect(screen.queryAllByRole('link')).toEqual([]);
  });

  it('a person who may edit the settings and is not the root meets the five that save them, under their headings', () => {
    draw(
      <SettingsLanding
        config={config}
        unsaved={[]}
        user={{ name: 'Hạnh', root: false, permissions: { 'settings.canEdit': true } }}
      />,
      'en',
      '/settings',
    );

    expect(headings().map((heading) => heading.textContent)).toEqual([
      words.groupsCompany,
      words.groupsOrders,
      words.groupsProducts,
    ]);
    expect(screen.getAllByRole('link')).toHaveLength(5);
  });

  it('draws a row with its value under its name, the company’s colour before it, and the unsaved mark beside the name of a section holding a change', () => {
    const { container } = draw(
      <SettingsLanding config={config} unsaved={['branding']} />,
      'en',
      '/settings',
    );

    const [branding, languages] = screen.getAllByRole('link');
    expect(branding.textContent).toContain(config.name);
    expect(branding.textContent).toContain(words.unsaved);
    expect(languages.textContent).not.toContain(words.unsaved);
    // the mark keeps its warning tone, as the line before it did
    expect(
      screen.getByText(words.unsaved).closest('.mantine-Badge-root')?.getAttribute('style'),
    ).toContain('--mantine-color-warning-');
    expect(container.querySelector('[style*="rgb(47, 125, 109)"]')).not.toBeNull();
  });

  it('draws a section the root may not set no card for, each of the eleven by its own tick, and every card where none is saved', () => {
    const root: UserView = { name: 'root', root: true, permissions: {} };
    const names = Object.values(words.group).map((group) => group.name);
    const cards = () => screen.queryAllByRole('link').map((link) => link.textContent ?? '');
    const has = (name: string) => cards().some((card) => card.startsWith(name));

    const none = draw(
      <SettingsLanding config={config} unsaved={[]} user={root} />,
      'en',
      '/settings',
    );
    expect(names.every(has)).toBe(true);
    none.unmount();

    const starting = draw(
      <SettingsLanding config={config} unsaved={[]} user={root} shown={STARTING_SHOWN} />,
      'en',
      '/settings',
    );
    expect(names.filter(has)).toEqual([words.group.branding.name]);
    starting.unmount();

    for (const id of Object.keys(ALL_SHOWN) as (keyof typeof ALL_SHOWN)[]) {
      const one = draw(
        <SettingsLanding
          config={config}
          unsaved={[]}
          user={root}
          shown={{ ...STARTING_SHOWN, [id]: true }}
        />,
        'en',
        '/settings',
      );
      expect(names.filter(has).sort()).toEqual(
        [...new Set([words.group.branding.name, words.group[id].name])].sort(),
      );
      one.unmount();
    }
  });
});
